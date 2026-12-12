-- ============================================================
-- Whallion: fewer "starting with" prompts, and lists of people.
-- Only adds: new versions of two functions that do what they did
-- before, plus:
--   wh_bundle   also says which prompts are lists of people (a
--               first or a last name may start with the letter)
--   wh_new_day  takes at most one letter prompt a day, and on about
--               half the days none; the General kinds with the most
--               unused master lists go first
-- ============================================================

-- prompts with their answers (tiers from that day's fixed table), words, letter and names
create or replace function public.wh_bundle(p_ids jsonb, p_day date)
returns jsonb
language sql stable security definer set search_path = public as $$
    with ids as (select array(select jsonb_array_elements_text(p_ids)) as a)
    select coalesce(jsonb_agg(jsonb_build_object(
        'id', p.id, 'text', p.text, 'kind', p.kind, 'letter', p.letter, 'names', p.names,
        'answers', (select coalesce(jsonb_agg(jsonb_build_object(
                        'id', a.id, 'name', a.name, 'aliases', a.aliases, 'hidden', a.hidden,
                        'tier', coalesce((d.tiers -> p.id -> a.id::text ->> 't')::int, a.tier),
                        's', coalesce((d.tiers -> p.id -> a.id::text ->> 's')::numeric, wh_start_share(a.tier))) order by a.id), '[]')
                    from wh_answers a where a.prompt_id = p.id and not a.retired),
        'which', (select coalesce(jsonb_agg(m.word), '[]') from wh_marks m where m.prompt_id = p.id and m.kind = 'which'),
        'not', (select coalesce(jsonb_agg(m.word), '[]') from wh_marks m where m.prompt_id = p.id and m.kind = 'not')
    ) order by array_position(ids.a, p.id)), '[]')
    from ids cross join wh_prompts p left join wh_days d on d.day = p_day
    where p.id = any (ids.a);
$$;

create or replace function public.wh_new_day(p_day date)
returns setof public.wh_days
language plpgsql security definer set search_path = public as $$
declare
    d wh_days%rowtype;
    chosen text[] := '{}';
    kinds text[] := '{}';
    ocean record;
    k record;
    pid text;
    pkind text;
    plet text;
    used text[] := '{}';                    -- letters used today
    letter_ok boolean := random() < 0.5;   -- about half the days may have one letter prompt
    anchor date;
    tbl jsonb := '{}';
begin
    select * into d from wh_days where day = p_day;
    if found then return next d; return; end if;
    perform pg_advisory_xact_lock(hashtext('wh_new_day'));
    select * into d from wh_days where day = p_day;
    if found then return next d; return; end if;

    -- the Ocean prompt: unused first, a master list before a letter prompt (and no
    -- letter prompt on a day without one unless there's nothing else), from the kind
    -- with the most unused prompts
    select p.id, p.kind, p.letter into ocean
    from wh_prompts p
    left join (select kind, count(*) as c from wh_prompts
               where use = 'daily' and not retired and last_daily is null and pack in ('general', 'ocean')
               group by kind) u on u.kind = p.kind
    where p.use = 'daily' and not p.retired and p.pack = 'ocean'
    order by (p.letter is not null and not letter_ok), p.last_daily asc nulls first, (p.letter is not null), coalesce(u.c, 0) desc, random()
    limit 1;
    if ocean.id is not null then
        chosen := array[ocean.id];
        kinds := array[ocean.kind];
        if ocean.letter is not null then letter_ok := false; used := array[ocean.letter]; end if;
    end if;

    -- General Knowledge: one unused prompt from each of the kinds with the most unused
    -- master lists; the first kind that can gives today's letter prompt, if today has one
    for k in
        select kind from wh_prompts
        where use = 'daily' and not retired and pack = 'general' and last_daily is null and kind <> all (kinds)
        group by kind
        order by count(*) filter (where letter is null) desc, count(*) desc, random()
    loop
        exit when coalesce(array_length(chosen, 1), 0) >= 7;
        pid := null;
        select id, letter into pid, plet from wh_prompts
        where use = 'daily' and not retired and pack = 'general' and last_daily is null and kind = k.kind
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
            where use = 'daily' and not retired and pack = 'general' and kind <> all (kinds) and id <> all (chosen)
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
    insert into wh_days (day, number, prompts, tiers)
    values (p_day, case when anchor is null then 1 else greatest(1, p_day - anchor + 1) end, chosen, tbl)
    returning * into d;
    delete from wh_salt where day < p_day - 1;
    return next d;
end $$;
