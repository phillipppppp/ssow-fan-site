-- Whallion milestone E: speed and theme days. Only adds:
--   wh_days.size     the day's bank size (the home screen's size line), worked out once
--                    by wh_day_size and cleared by a bank upload
--   wh_day_size      returns the day's stored size, working it out (wh_pool_size,
--                    unchanged) the first time it's asked for that day
--   wh_prompts.theme a theme that isn't a pack ('philippines', from the bank's
--                    "theme:" line); those prompts are kept for their theme day
--   wh_days.theme    the day's theme, from its weekday (UTC): Monday ocean,
--                    Wednesday crypto, Friday ssow, Sunday philippines; null on a mixed day
--                    (SSoW Day takes only SSoW lists with 30+ answers, as the owner asked)
--   wh_new_day       the day picker as before (20261218000000), plus theme days
--   wh_pool_left     as before, plus what each theme has left
-- Every wh_* function stays for the service role only.

alter table public.wh_days add column if not exists size jsonb;

-- The bank size for the home screen, stored with the day: wh_pool_size counts every
-- answer (0.5-2 s on the live database), so it's worked out once a day, not once per
-- fresh copy of the function. A day not made yet gets the size and nothing is stored
-- (only a day that exists has its Daily prompts picked, which the size leaves out).
create or replace function public.wh_day_size(p_day date)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
    v jsonb;
begin
    select size into v from wh_days where day = p_day;
    -- no day yet: its Daily prompts aren't picked, so the size isn't the day's; nothing is stored
    if not found then return wh_pool_size(p_day); end if;
    if v is not null then return v; end if;
    v := wh_pool_size(p_day);
    update wh_days set size = v where day = p_day;
    return v;
end $$;

alter table public.wh_prompts add column if not exists theme text check (theme in ('philippines'));
alter table public.wh_days add column if not exists theme text check (theme in ('ocean', 'crypto', 'ssow', 'philippines'));

-- The unused Daily prompts, and about how many days they last. A week takes 14 Ocean
-- prompts (Ocean Day's 7, SSoW Day's 4 and one on each mixed day; 15 or more while fewer than
-- 3 SSoW lists have 30+ answers) and 24 General ones (6 on each mixed day, 3 on the Crypto
-- and Philippines Days); letter prompts are left out of the days, to be safe. Prompts kept
-- for a theme count only under themes (their master lists; SSoW only those with 30+ answers).
create or replace function public.wh_pool_left()
returns jsonb
language sql stable security definer set search_path = public as $$
    select jsonb_build_object('general', c.g, 'ocean', c.o,
                              'days', least(floor(c.om * 7 / (10.0 + case when s.n = 0 then 1 else 7 - least(3, s.n) end)),
                                            floor(c.gm * 7 / (24.0 + case when s.n = 0 then 6 else 0 end)))::int,
                              'themes', jsonb_build_object('crypto', c.cr, 'ssow', c.ss, 'philippines', c.ph))
    from (select count(*) filter (where w.pack = 'general' and w.use = 'daily' and w.theme is null)::int as g,
                 count(*) filter (where w.pack = 'ocean' and w.use = 'daily' and w.theme is null)::int as o,
                 count(*) filter (where w.pack = 'general' and w.use = 'daily' and w.theme is null and w.letter is null)::int as gm,
                 count(*) filter (where w.pack = 'ocean' and w.use = 'daily' and w.theme is null and w.letter is null)::int as om,
                 count(*) filter (where w.pack = 'crypto' and w.theme is null and w.letter is null)::int as cr,
                 count(*) filter (where w.pack = 'ssow' and w.theme is null and w.letter is null and (select count(*) from wh_answers a where a.prompt_id = w.id) >= 30)::int as ss,
                 count(*) filter (where w.theme = 'philippines' and w.use = 'daily' and w.letter is null)::int as ph
          from wh_prompts w
          where not w.retired and w.last_daily is null) c,
         -- the SSoW lists SSoW Day can take, used or not (a used one comes again)
         (select count(*)::int as n from wh_prompts p
          where not p.retired and p.pack = 'ssow' and p.theme is null and p.letter is null and (select count(*) from wh_answers a where a.prompt_id = p.id) >= 30) s;
$$;

-- The day picker, as before (20261218000000), plus theme days. The theme comes from the
-- weekday (UTC): Monday Ocean Day takes 7 Ocean prompts; Wednesday (Crypto & Web3) and Sunday
-- (Philippines) take 4 of the theme's prompts and 3 General ones of other kinds; Friday (SSoW)
-- takes the SSoW pack's mix: 3 SSoW lists with 30+ answers (fewer if fewer have), then Ocean
-- prompts to 7; the other days are mixed, as before (1 Ocean and 6 General, 7 kinds).
-- A theme's prompts: unused first, then kinds the day doesn't have yet, a master list
-- before a letter prompt, the longest-ago used when none is unused (with a warning); never
-- a list and its own letter prompt on one day; a letter prompt only if it's Daily-sized
-- (use 'daily'), and still at most one a day. Crypto and SSoW master lists count though
-- they're 'bank' prompts (the packs have no Daily ones). A theme with no prompts makes a
-- mixed day with no theme (SSoW: none with 30+ answers). Prompts kept for a theme
-- (wh_prompts.theme) come only on its day.
create or replace function public.wh_new_day(p_day date)
returns setof public.wh_days
language plpgsql security definer set search_path = public as $$
declare
    d wh_days%rowtype;
    chosen text[] := '{}';
    kinds text[] := '{}';
    lists text[] := '{}';                   -- today's lists (a letter prompt counts as its list)
    ocean record;
    k record;
    t record;
    pool text;                              -- the theme's prompts, then (SSoW Day) Ocean
    pid text;
    pkind text;
    plet text;
    used text[] := '{}';                    -- letters used today
    letter_ok boolean := random() < 0.5;   -- about half the days may have one letter prompt
    anchor date;
    tbl jsonb := '{}';
    day_theme text := case extract(isodow from p_day)::int
                          when 1 then 'ocean' when 3 then 'crypto' when 5 then 'ssow' when 7 then 'philippines' end;
begin
    select * into d from wh_days where day = p_day;
    if found then return next d; return; end if;
    perform pg_advisory_xact_lock(hashtext('wh_new_day'));
    select * into d from wh_days where day = p_day;
    if found then return next d; return; end if;

    -- a theme day: the theme's prompts first (Ocean Day 7, SSoW Day 3, the others 4); on
    -- SSoW Day, Ocean prompts then fill the day to 7, as in the SSoW pack
    if day_theme is not null then
        foreach pool in array case day_theme when 'ssow' then array['ssow', 'ocean'] else array[day_theme] end loop
            loop
                exit when coalesce(array_length(chosen, 1), 0) >= case pool when 'ocean' then 7 when 'ssow' then 3 else 4 end;
                select p.id, p.kind, p.letter, p.last_daily into t
                from wh_prompts p
                left join (select q.kind, count(*) as c from wh_prompts q
                           where not q.retired and q.last_daily is null and q.letter is null
                             and case pool
                                     when 'ocean' then q.pack = 'ocean' and q.use = 'daily' and q.theme is null
                                     when 'philippines' then q.theme = 'philippines' and q.use = 'daily'
                                     else q.pack = pool and q.theme is null end
                           group by q.kind) u on u.kind = p.kind
                where not p.retired and p.id <> all (chosen)
                  and case pool
                          when 'ocean' then p.pack = 'ocean' and p.use = 'daily' and p.theme is null
                          when 'philippines' then p.theme = 'philippines' and p.use = 'daily'
                          else p.pack = pool and p.theme is null and (p.use = 'daily' or p.letter is null) end
                  -- SSoW Day: only lists with 30+ answers (the small trait lists are too hard for a Daily)
                  and (pool <> 'ssow' or (select count(*) from wh_answers a where a.prompt_id = p.id) >= 30)
                  and (p.letter is null or letter_ok)
                  and case when p.letter is null then p.id else regexp_replace(p.id, '-[a-z]$', '') end <> all (lists)
                order by (p.last_daily is not null), (p.kind = any (kinds)), (p.letter is not null),
                         p.last_daily asc nulls first, coalesce(u.c, 0) desc, random()
                limit 1;
                exit when not found;
                if t.last_daily is not null then
                    raise warning 'whallion: no unused % theme prompt left (reusing % from % on %)', pool, t.id, t.last_daily, p_day;
                end if;
                chosen := chosen || t.id;
                kinds := kinds || t.kind;
                lists := lists || case when t.letter is null then t.id else regexp_replace(t.id, '-[a-z]$', '') end;
                if t.letter is not null then letter_ok := false; used := used || t.letter; end if;
            end loop;
            -- a theme with no prompts at all (SSoW: none with 30+ answers): a mixed day
            if coalesce(array_length(chosen, 1), 0) = 0 then day_theme := null; exit; end if;
        end loop;
    end if;

    -- a mixed day: the Ocean prompt, as before: unused first, a master list before a letter
    -- prompt (and no letter prompt on a day without one unless there's nothing else), from
    -- the kind with the most unused prompts
    if day_theme is null then
        select p.id, p.kind, p.letter, p.last_daily into ocean
        from wh_prompts p
        left join (select kind, count(*) as c from wh_prompts
                   where use = 'daily' and not retired and last_daily is null and pack in ('general', 'ocean') and theme is null
                   group by kind) u on u.kind = p.kind
        where p.use = 'daily' and not p.retired and p.pack = 'ocean' and p.theme is null
        order by (p.letter is not null and not letter_ok), p.last_daily asc nulls first, (p.letter is not null), coalesce(u.c, 0) desc, random()
        limit 1;
        if ocean.id is not null then
            chosen := array[ocean.id];
            kinds := array[ocean.kind];
            if ocean.letter is not null then letter_ok := false; used := array[ocean.letter]; end if;
        end if;
        -- no unused Ocean prompt left: say so, as for General below
        if ocean.id is null then
            raise warning 'whallion: no Ocean prompt for the Daily on %', p_day;
        elsif ocean.last_daily is not null then
            raise warning 'whallion: no unused Ocean prompt left (reusing % from % on %)', ocean.id, ocean.last_daily, p_day;
        end if;
    end if;

    -- General Knowledge: one unused prompt from each of the kinds with the most unused
    -- master lists; the first kind that can gives today's letter prompt, if today has one
    for k in
        select kind from wh_prompts
        where use = 'daily' and not retired and pack = 'general' and theme is null and last_daily is null and kind <> all (kinds)
        group by kind
        order by count(*) filter (where letter is null) desc, count(*) desc, random()
    loop
        exit when coalesce(array_length(chosen, 1), 0) >= 7;
        pid := null;
        select id, letter into pid, plet from wh_prompts
        where use = 'daily' and not retired and pack = 'general' and theme is null and last_daily is null and kind = k.kind
          and (letter is null or letter_ok)
        order by (letter is null) = letter_ok, random()
        limit 1;
        continue when pid is null;
        chosen := chosen || pid;
        kinds := kinds || k.kind;
        if plet is not null then letter_ok := false; used := used || plet; end if;
    end loop;

    -- not enough unused kinds left: the oldest-used prompts of other kinds, still at
    -- most one letter prompt (more only if nothing else is left, and then no letter twice while it can avoid it)
    if coalesce(array_length(chosen, 1), 0) < 7 then
        raise warning 'whallion: the Daily pool is running out (% from used prompts on %)', 7 - coalesce(array_length(chosen, 1), 0), p_day;
    end if;
    for loose in 0..1 loop
        loop
            exit when coalesce(array_length(chosen, 1), 0) >= 7;
            pid := null;
            select id, kind, letter into pid, pkind, plet from wh_prompts
            where use = 'daily' and not retired and pack = 'general' and theme is null and kind <> all (kinds) and id <> all (chosen)
              and (loose = 1 or letter is null or letter_ok)
            order by coalesce(letter = any (used), false), last_daily asc nulls first, random()
            limit 1;
            exit when pid is null;
            chosen := chosen || pid;
            kinds := kinds || pkind;
            if plet is not null then letter_ok := false; used := used || plet; end if;
        end loop;
    end loop;
    if coalesce(array_length(chosen, 1), 0) < 7 then
        raise exception 'whallion: fewer than 7 kinds of Daily prompts in the bank';
    end if;

    select array_agg(x order by random()) into chosen from unnest(chosen) x;
    foreach pid in array chosen loop
        tbl := tbl || jsonb_build_object(pid, wh_table(pid));
    end loop;
    update wh_prompts set last_daily = p_day where id = any (chosen);

    select day into anchor from wh_days where number = 1 order by day limit 1;
    insert into wh_days (day, number, prompts, tiers, theme)
    values (p_day, case when anchor is null then 1 else greatest(1, p_day - anchor + 1) end, chosen, tbl, day_theme)
    returning * into d;
    delete from wh_salt where day < p_day - 1;
    return next d;
end $$;

-- Only the service role (the edge function) may call any of this.
do $$
declare f regprocedure;
begin
    for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname like 'wh\_%'
    loop
        execute format('revoke execute on function %s from public, anon, authenticated', f);
        execute format('grant execute on function %s to service_role', f);
    end loop;
end $$;
