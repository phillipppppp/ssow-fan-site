-- ============================================================
-- Whallion milestone B: Unlimited Dive, packs, Pearl claims and
-- "Use my whale".
--
-- Only adds: new tables, columns and functions. Unlimited dives
-- ("runs") have their own table, so the Daily's tables, functions,
-- rarity counts and board don't change. The one replaced function
-- is the daily cleanup, which also clears old Unlimited runs and
-- now keeps players who play only Unlimited (it deletes less than
-- before, never more).
-- ============================================================

-- the board picture, and how many Unlimited prompts a player has answered
alter table public.wh_players add column if not exists avatar   jsonb;      -- { kind: 'og', id } or { kind: 'alt', v }
alter table public.wh_players add column if not exists image    text;       -- its picture, looked up by the function
alter table public.wh_players add column if not exists answered integer not null default 0;

-- a list of people: a first or a last name may start with a prompt's letter
alter table public.wh_prompts add column if not exists names boolean not null default false;

-- an Unlimited dive: 7 prompts from the pack the player chose
create table if not exists public.wh_runs (
    id          uuid primary key default gen_random_uuid(),
    player_id   uuid not null references public.wh_players (id) on delete cascade,
    pack        text not null check (pack in ('mixed', 'general', 'ocean', 'crypto', 'ssow')),
    day         date not null,                         -- the UTC day it started (limits, Pearls, cleanup)
    prompts     text[] not null,
    step        smallint not null default 0,
    issued_at   timestamptz not null default now(),
    tried       text,
    answers     jsonb not null default '[]',
    depth       integer not null default 0,
    rarest      real,
    total_ms    integer not null default 0,
    started_at  timestamptz not null default now(),
    touched_at  timestamptz not null default now(),
    finished_at timestamptz,
    net         text,
    flagged     text,                                  -- 'fast', or 'left' when another pack was chosen
    version     integer not null default 0
);
-- one unfinished run per player, even with two tabs
create unique index if not exists wh_runs_open on public.wh_runs (player_id) where finished_at is null;
create index if not exists wh_runs_net on public.wh_runs (day, net);
create index if not exists wh_runs_day on public.wh_runs (day);

-- every prompt a player has been shown (Unlimited, and their own Dailies), so it doesn't come back too soon
create table if not exists public.wh_seen (
    player_id   uuid not null references public.wh_players (id) on delete cascade,
    prompt_id   text not null references public.wh_prompts (id) on delete cascade,
    seen_at     timestamptz not null default now(),
    primary key (player_id, prompt_id)
);

-- Pearls paid for a finished dive or run: one claim each; the page adds them once by its id
create table if not exists public.wh_claims (
    id          uuid primary key default gen_random_uuid(),
    player_id   uuid not null references public.wh_players (id) on delete cascade,
    source      text not null check (source in ('daily', 'unlimited')),
    ref         uuid not null,                         -- the dive or run
    day         date not null,
    pearls      integer not null check (pearls >= 0),
    created_at  timestamptz not null default now(),
    unique (source, ref)
);
create index if not exists wh_claims_player_day on public.wh_claims (player_id, day, source);

alter table public.wh_runs   enable row level security;
alter table public.wh_seen   enable row level security;
alter table public.wh_claims enable row level security;
revoke all on public.wh_runs, public.wh_seen, public.wh_claims from public, anon, authenticated;
grant select, insert, update, delete on public.wh_runs, public.wh_seen, public.wh_claims to service_role;

-- ------------------------------------------------------------
-- The size: the whole bank (every prompt not retired and its
-- answers), and per pack what Unlimited can play on a day: every
-- prompt but that day's Daily prompts (so nobody can look up
-- today's answers in Unlimited). The master lists are Daily
-- prompts, and a run has at most one letter prompt, so Unlimited
-- shares them with the Daily. Crypto runs are filled up with
-- General prompts and SSoW runs with Ocean ones, so those count too.
-- ------------------------------------------------------------
create or replace function public.wh_pool_size(p_day date)
returns jsonb
language sql stable security definer set search_path = public as $$
    with bank as (
        select p.pack, p.use, p.last_daily,
               (select count(*) from wh_answers a where a.prompt_id = p.id and not a.retired) as n
        from wh_prompts p
        where not p.retired
    ),
    pool as (
        select pack, n from bank where last_daily is null or last_daily < p_day
    ),
    part as (
        select k, (select jsonb_build_object('prompts', count(*), 'answers', coalesce(sum(n), 0))
                   from pool where pack = any (case k when 'mixed'  then array['general', 'ocean']
                                                       when 'crypto' then array['crypto', 'general']
                                                       when 'ssow'   then array['ssow', 'ocean']
                                                       else array[k] end)) as v
        from unnest(array['mixed', 'general', 'ocean', 'crypto', 'ssow']) k
    )
    select jsonb_build_object(
        'prompts', (select count(*) from bank),
        'answers', (select coalesce(sum(n), 0) from bank),
        'packs', (select jsonb_object_agg(k, v) from part));
$$;

-- a player's own Daily prompts count as seen
create or replace function public.wh_mark_seen(p_player uuid, p_ids jsonb)
returns void
language sql security definer set search_path = public as $$
    insert into wh_seen (player_id, prompt_id)
    select p_player, p.id from wh_prompts p where p.id in (select jsonb_array_elements_text(p_ids))
    on conflict (player_id, prompt_id) do update set seen_at = excluded.seen_at;
$$;

-- Start (or resume) a player's Unlimited run.
--   The same pack resumes their unfinished run; another pack closes it as 'left'.
--   A network that started p_net_cap runs today can't start more.
--   It plays every prompt of the pack but today's Daily prompts.
--   A Crypto run is 3 Crypto prompts filled up with General ones, an SSoW run
--   3 SSoW prompts filled up with Ocean ones (and more of its own if those run
--   short), so the small packs don't repeat after a dive or two.
--   Prompts they've seen don't come back until the unseen ones can't fill the
--   run or they've seen 90% of a pack; then the run takes the unseen ones first,
--   and their list for that pack starts over.
--   A run has at most one letter prompt ("... starting with B"), and takes
--   different kinds where it can, then different master lists, then anything.
create or replace function public.wh_run_start(p_player uuid, p_pack text, p_day date, p_net text, p_net_cap integer, p_now timestamptz)
returns setof public.wh_runs
language plpgsql security definer set search_path = public as $$
declare
    r wh_runs%rowtype;
    main text[];
    fill text[];
    quota integer := 7;
    cur text[];
    want integer;
    total integer;
    unseen integer;
    chosen text[] := '{}';
    kinds text[] := '{}';
    masters text[] := '{}';
    letters integer := 0;
    c record;
begin
    case p_pack
        when 'mixed'   then main := array['general', 'ocean'];
        when 'general' then main := array['general'];
        when 'ocean'   then main := array['ocean'];
        when 'crypto'  then main := array['crypto']; fill := array['general']; quota := 3;
        when 'ssow'    then main := array['ssow'];   fill := array['ocean'];   quota := 3;
        else raise exception 'whallion: unknown pack';
    end case;
    perform pg_advisory_xact_lock(hashtext('wh_run:' || p_player::text));

    select * into r from wh_runs where player_id = p_player and finished_at is null;
    if found then
        if r.pack = p_pack then return next r; return; end if;
        update wh_runs set finished_at = p_now, flagged = coalesce(flagged, 'left'), version = version + 1 where id = r.id;
    end if;

    if p_net is not null and (select count(*) from wh_runs x where x.day = p_day and x.net = p_net) >= p_net_cap then
        raise exception 'whallion: network limit';
    end if;

    -- at most one letter prompt a run: count the others, and one letter prompt
    select count(*) filter (where p.letter is null) + least(count(*) filter (where p.letter is not null), 1) into total
    from wh_prompts p
    where p.pack = any (main || coalesce(fill, '{}')) and not p.retired and (p.last_daily is null or p.last_daily < p_day);
    if total < 7 then raise exception 'whallion: fewer than 7 prompts in this pack'; end if;

    -- part 1: the pack itself (3 for Crypto and SSoW); part 2: the fill-up pack;
    -- part 3: the pack itself again, if the fill-up pack ran short
    for part in 1..3 loop
        if part = 1 then cur := main; want := case when fill is null then 7 else quota end;
        elsif fill is null then exit;
        elsif part = 2 then cur := fill; want := 7;
        else cur := main; want := 7;
        end if;
        continue when coalesce(array_length(chosen, 1), 0) >= want;

        select count(*), count(*) filter (where not exists (select 1 from wh_seen s where s.player_id = p_player and s.prompt_id = p.id))
        into total, unseen
        from wh_prompts p
        where p.pack = any (cur) and not p.retired and (p.last_daily is null or p.last_daily < p_day);
        -- round 1 takes prompts they haven't seen. Then, if those couldn't fill the
        -- run or they've seen 90% of the pack, their list starts over and round 2 fills it.
        for round in 1..2 loop
            if round = 2 then
                exit when coalesce(array_length(chosen, 1), 0) >= want and (total - unseen) < 0.9 * total;
                delete from wh_seen s using wh_prompts p
                where s.player_id = p_player and s.prompt_id = p.id and p.pack = any (cur);
            end if;
            for pass in 1..3 loop
                exit when coalesce(array_length(chosen, 1), 0) >= want;
                for c in
                    select p.id, p.kind, p.letter,
                           case when p.letter is not null then regexp_replace(p.id, '-[a-z]$', '') else p.id end as master
                    from wh_prompts p
                    where p.pack = any (cur) and not p.retired and (p.last_daily is null or p.last_daily < p_day)
                      and p.id <> all (chosen)
                      and not exists (select 1 from wh_seen s where s.player_id = p_player and s.prompt_id = p.id)
                    order by random()
                loop
                    exit when coalesce(array_length(chosen, 1), 0) >= want;
                    continue when c.letter is not null and letters >= 1;
                    continue when pass = 1 and c.kind = any (kinds);
                    continue when pass = 2 and c.master = any (masters);
                    chosen := chosen || c.id;
                    kinds := kinds || c.kind;
                    masters := masters || c.master;
                    if c.letter is not null then letters := letters + 1; end if;
                end loop;
            end loop;
        end loop;
    end loop;
    select array_agg(x order by random()) into chosen from unnest(chosen) x;

    insert into wh_runs (player_id, pack, day, prompts, net, issued_at, started_at, touched_at)
    values (p_player, p_pack, p_day, chosen, p_net, p_now, p_now, p_now)
    returning * into r;
    insert into wh_seen (player_id, prompt_id, seen_at)
    select p_player, x, p_now from unnest(chosen) x
    on conflict (player_id, prompt_id) do update set seen_at = excluded.seen_at;
    return next r;
end $$;

-- save a run if nobody saved it since it was read; a right answer adds to the
-- player's Unlimited count, an unlisted one is logged for review. Rarity counts
-- (wh_answers.n) never change here.
create or replace function public.wh_save_run(
    p_id uuid, p_version integer, p_step smallint, p_issued_at timestamptz, p_tried text,
    p_answers jsonb, p_depth integer, p_rarest real, p_total_ms integer, p_finished boolean,
    p_flag text, p_now timestamptz, p_answered boolean, p_log_prompt text, p_log_key text, p_log_example text
)
returns integer
language plpgsql security definer set search_path = public as $$
declare v integer; pl uuid;
begin
    update wh_runs set
        step = p_step, issued_at = p_issued_at, tried = p_tried, answers = p_answers, depth = p_depth,
        rarest = p_rarest, total_ms = p_total_ms, touched_at = p_now,
        finished_at = case when p_finished and finished_at is null then p_now else finished_at end,
        flagged = coalesce(flagged, p_flag), version = version + 1
    where id = p_id and version = p_version
    returning version, player_id into v, pl;
    if v is null then return null; end if;
    if p_answered then
        update wh_players set answered = answered + 1 where id = pl;
    end if;
    if p_log_key is not null and p_log_key <> '' then
        insert into wh_unlisted (prompt_id, key, example, first_seen, last_seen)
        values (p_log_prompt, p_log_key, left(p_log_example, 80), p_now, p_now)
        on conflict (prompt_id, key) do update set count = wh_unlisted.count + 1, last_seen = excluded.last_seen;
    end if;
    return v;
end $$;

-- prompts with their answers, tiers from the real counts so far (wh_table), in the order wanted.
-- Each prompt's table is worked out once (materialized): left to the planner, it was
-- worked out again for every answer, which takes minutes on a list of 2,000 answers.
create or replace function public.wh_run_bundle(p_ids jsonb)
returns jsonb
language sql stable security definer set search_path = public as $$
    with ids as (select array(select jsonb_array_elements_text(p_ids)) as a),
         tables as materialized (
             select p.id, wh_table(p.id) as tbl from ids cross join wh_prompts p where p.id = any (ids.a)
         )
    select coalesce(jsonb_agg(jsonb_build_object(
        'id', p.id, 'text', p.text, 'kind', p.kind, 'letter', p.letter, 'names', p.names,
        'answers', (select coalesce(jsonb_agg(jsonb_build_object(
                        'id', a.id, 'name', a.name, 'aliases', a.aliases, 'hidden', a.hidden,
                        'tier', coalesce((t.tbl -> a.id::text ->> 't')::int, a.tier),
                        's', coalesce((t.tbl -> a.id::text ->> 's')::numeric, wh_start_share(a.tier))) order by a.id), '[]')
                    from wh_answers a where a.prompt_id = p.id and not a.retired),
        'which', (select coalesce(jsonb_agg(m.word), '[]') from wh_marks m where m.prompt_id = p.id and m.kind = 'which'),
        'not', (select coalesce(jsonb_agg(m.word), '[]') from wh_marks m where m.prompt_id = p.id and m.kind = 'not')
    ) order by array_position(ids.a, p.id)), '[]')
    from ids cross join wh_prompts p join tables t on t.id = p.id
    where p.id = any (ids.a);
$$;

-- Pearls for a finished dive or run: made once per dive (asking again gives the same claim).
-- With a cap, only the first p_cap paying claims of that source each UTC day pay.
create or replace function public.wh_claim(p_player uuid, p_source text, p_ref uuid, p_day date, p_pearls integer, p_cap integer)
returns table (id uuid, pearls integer)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare c wh_claims%rowtype; paid integer;
begin
    if p_source not in ('daily', 'unlimited') then raise exception 'whallion: unknown claim source'; end if;
    perform pg_advisory_xact_lock(hashtext('wh_claim:' || p_player::text));
    select * into c from wh_claims w where w.source = p_source and w.ref = p_ref;
    if not found then
        if p_cap is not null then
            select count(*) into paid from wh_claims w
            where w.player_id = p_player and w.day = p_day and w.source = p_source and w.pearls > 0;
            if paid >= p_cap then p_pearls := 0; end if;
        end if;
        insert into wh_claims (player_id, source, ref, day, pearls)
        values (p_player, p_source, p_ref, p_day, greatest(coalesce(p_pearls, 0), 0))
        returning * into c;
    end if;
    return query select c.id, c.pearls;
end $$;

-- "Use my whale": the avatar the browser chose and the picture the function found
create or replace function public.wh_set_avatar(p_key_hash text, p_avatar jsonb, p_image text)
returns void
language sql security definer set search_path = public as $$
    update wh_players set avatar = p_avatar, image = p_image where key_hash = p_key_hash;
$$;

-- the board's pictures: { player id: image } for the players that have one
create or replace function public.wh_images(p_ids jsonb)
returns jsonb
language sql stable security definer set search_path = public as $$
    select coalesce(jsonb_object_agg(p.id::text, p.image), '{}')
    from wh_players p
    where p.id::text in (select jsonb_array_elements_text(p_ids)) and p.image is not null and not p.hidden;
$$;

-- The daily cleanup, as before, plus: old Unlimited runs (unfinished from before
-- yesterday, any older than 30 days) and old claims go, and a player who has
-- runs or has answered in Unlimited is kept.
create or replace function public.wh_cleanup()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
    delete from wh_dives where finished_at is null and day < new.day - 1;
    delete from wh_runs where (finished_at is null and day < new.day - 1) or day < new.day - 30;
    delete from wh_claims where day < new.day - 30;
    delete from wh_players p
    where p.name is null and p.created_at < new.day - 1 and p.answered = 0
      and not exists (select 1 from wh_dives d where d.player_id = p.id)
      and not exists (select 1 from wh_runs r where r.player_id = p.id);
    return null;
end;
$$;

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
