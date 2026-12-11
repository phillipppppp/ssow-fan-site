-- ============================================================
-- Whallion backend: the answer bank, the Daily Dive, the board.
--
-- The answer lists are the game: if a browser could read them,
-- anyone could look up the rare answers. So nothing here is
-- readable or writable from a browser: RLS is on with no policies,
-- every grant to anon and authenticated is revoked, and the wh_*
-- functions can only be called by the service role (the whallion
-- edge function). The function sends one prompt at a time and
-- checks every answer itself.
--
-- This migration only ADDS wh_* objects; it changes nothing the
-- other games use.
--
-- Players are a secret key kept in their browser (only its SHA-256
-- is stored here) and a board name. A dive's network is a hash of
-- its IP address with a salt that's replaced every day and deleted
-- the day after, so it can't be traced back later.
-- ============================================================

create extension if not exists citext;

-- ------------------------------------------------------------
-- The bank: prompts, their answers, and their which/not words.
-- Loaded by tools/whallion-bank.js from the private bank files.
-- ------------------------------------------------------------

create table if not exists public.wh_prompts (
    id          text primary key check (id ~ '^[a-z0-9][a-z0-9-]{1,60}$'),
    pack        text not null check (pack in ('general', 'ocean', 'crypto', 'ssow')),
    kind        text not null,
    use         text not null check (use in ('daily', 'bank')),
    text        text not null,
    retired     boolean not null default false,
    last_daily  date,                                  -- when it was last a Daily
    updated_at  timestamptz not null default now()
);

create table if not exists public.wh_answers (
    id          bigint generated always as identity primary key,
    prompt_id   text not null references public.wh_prompts (id) on delete cascade,
    name        text not null,
    aliases     text[] not null default '{}',
    keys        text[] not null default '{}',          -- matcher keys (whallion-match.js), for re-scoring
    tier        smallint not null check (tier between 1 and 6),   -- the starting tier
    hidden      boolean not null default false,        -- accepted, never shown as an example
    n           integer not null default 0,            -- times given in a Daily
    source      text not null default 'bank' check (source in ('bank', 'review')),
    retired     boolean not null default false,        -- removed from the bank; old dives still read
    unique (prompt_id, name)
);
create index if not exists wh_answers_prompt on public.wh_answers (prompt_id);

create table if not exists public.wh_marks (
    prompt_id   text not null references public.wh_prompts (id) on delete cascade,
    kind        text not null check (kind in ('which', 'not')),
    word        text not null,
    primary key (prompt_id, kind, word)
);

-- ------------------------------------------------------------
-- Days, players, dives.
-- ------------------------------------------------------------

create table if not exists public.wh_days (
    day         date primary key,
    number      integer not null,                      -- Dive #n
    prompts     text[] not null,                       -- the 7 prompt ids, in order
    tiers       jsonb not null default '{}',           -- { prompt: { answer id: { t: tier, s: share } } }, fixed for the day
    created_at  timestamptz not null default now()
);

create table if not exists public.wh_players (
    id          uuid primary key default gen_random_uuid(),
    key_hash    text not null unique check (key_hash ~ '^[0-9a-f]{64}$'),
    -- null until they pick one; the function enforces the full rule
    name        citext unique check (
                    name is null or (
                        char_length(name::text) between 2 and 16
                        and name::text !~ '[<>&"]')),
    created_at  timestamptz not null default now()
);

create table if not exists public.wh_dives (
    id          uuid primary key default gen_random_uuid(),
    player_id   uuid not null references public.wh_players (id) on delete cascade,
    mode        text not null default 'daily' check (mode in ('daily')),
    day         date not null references public.wh_days (day) on delete cascade,
    prompts     text[] not null,
    step        smallint not null default 0,           -- the prompt being played, 0 to 6
    issued_at   timestamptz not null default now(),    -- when that prompt's clock started
    tried       text,                                  -- key of the last "check your spelling?" / "which one?"
    answers     jsonb not null default '[]',           -- [{ said, key, kind, answer_id, name, tier, points, share, ms, tries }]
    depth       integer not null default 0,
    rarest      real,                                  -- the lowest share among its answers (board ties)
    total_ms    integer not null default 0,
    started_at  timestamptz not null default now(),
    touched_at  timestamptz not null default now(),
    finished_at timestamptz,
    net         text,                                  -- salted network hash
    flagged     text,                                  -- why it looks odd; never blocks
    version     integer not null default 0,            -- bumped on every save
    unique (player_id, mode, day)
);
create index if not exists wh_dives_board on public.wh_dives (day, mode, depth desc) where finished_at is not null;
create index if not exists wh_dives_net on public.wh_dives (day, net);

create table if not exists public.wh_unlisted (
    id          bigint generated always as identity primary key,
    prompt_id   text not null references public.wh_prompts (id) on delete cascade,
    key         text not null,
    example     text not null,
    count       integer not null default 1,
    first_seen  timestamptz not null default now(),
    last_seen   timestamptz not null default now(),
    status      text not null default 'new' check (status in ('new', 'accepted', 'rejected')),
    unique (prompt_id, key)
);

create table if not exists public.wh_salt (
    day         date primary key,
    salt        text not null
);

alter table public.wh_prompts  enable row level security;
alter table public.wh_answers  enable row level security;
alter table public.wh_marks    enable row level security;
alter table public.wh_days     enable row level security;
alter table public.wh_players  enable row level security;
alter table public.wh_dives    enable row level security;
alter table public.wh_unlisted enable row level security;
alter table public.wh_salt     enable row level security;

revoke all on public.wh_prompts, public.wh_answers, public.wh_marks, public.wh_days,
              public.wh_players, public.wh_dives, public.wh_unlisted, public.wh_salt
    from public, anon, authenticated;
grant select, insert, update, delete on public.wh_prompts, public.wh_answers, public.wh_marks, public.wh_days,
              public.wh_players, public.wh_dives, public.wh_unlisted, public.wh_salt
    to service_role;

-- ------------------------------------------------------------
-- Rarity. An answer given n times out of N in a prompt's Dailies
-- has the share (n + 40·s0) / (N + 40), where s0 is its starting
-- tier's expected share; the share decides the tier.
-- ------------------------------------------------------------

create or replace function public.wh_start_share(p_tier smallint)
returns numeric language sql immutable as $$
    select case p_tier when 1 then 0.20 when 2 then 0.08 when 3 then 0.035
                       when 4 then 0.015 when 5 then 0.006 else 0.002 end;
$$;

create or replace function public.wh_answer_tier(share numeric)
returns smallint language sql immutable as $$
    select (case when share >= 0.126 then 1 when share >= 0.053 then 2 when share >= 0.023 then 3
                 when share >= 0.0095 then 4 when share >= 0.0035 then 5 else 6 end)::smallint;
$$;

create or replace function public.wh_points(p_tier smallint)
returns integer language sql immutable as $$
    select case p_tier when 1 then 10 when 2 then 20 when 3 then 35
                       when 4 then 50 when 5 then 75 when 6 then 100 else 0 end;
$$;

-- a prompt's table right now: { answer id: { t: tier, s: share } }
create or replace function public.wh_table(p_prompt text)
returns jsonb language sql stable security definer set search_path = public as $$
    with a as (select id, n, tier from wh_answers where prompt_id = p_prompt and not retired),
         tot as (select coalesce(sum(n), 0) as nn from a)
    select coalesce(jsonb_object_agg(a.id::text, jsonb_build_object('t', wh_answer_tier(x.s), 's', round(x.s, 6))), '{}')
    from a cross join tot
    cross join lateral (select (a.n + 40 * wh_start_share(a.tier)) / (tot.nn + 40) as s) x;
$$;

-- ------------------------------------------------------------
-- A new day: 1 Ocean prompt and 6 General Knowledge prompts, 7
-- different kinds, from the Daily prompts not used yet. The kinds
-- with the most unused prompts go first (random among equals), so
-- the pool runs down evenly and every day can still have 7 kinds.
-- When the pool runs out, the oldest-used prompts come back, with
-- a warning in the log. The first request of the day makes it;
-- after that it's fixed, with its rarity table, for everyone.
-- ------------------------------------------------------------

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
    need integer;
    anchor date;
    tbl jsonb := '{}';
begin
    select * into d from wh_days where day = p_day;
    if found then return next d; return; end if;
    perform pg_advisory_xact_lock(hashtext('wh_new_day'));
    select * into d from wh_days where day = p_day;
    if found then return next d; return; end if;

    -- the Ocean prompt: unused first, from the kind with the most unused prompts
    select p.id, p.kind into ocean
    from wh_prompts p
    left join (select kind, count(*) as c from wh_prompts
               where use = 'daily' and not retired and last_daily is null and pack in ('general', 'ocean')
               group by kind) u on u.kind = p.kind
    where p.use = 'daily' and not p.retired and p.pack = 'ocean'
    order by p.last_daily asc nulls first, coalesce(u.c, 0) desc, random()
    limit 1;
    if ocean.id is not null then
        chosen := array[ocean.id];
        kinds := array[ocean.kind];
    end if;

    -- General Knowledge: the fullest unused kinds, one random prompt each
    need := 7 - coalesce(array_length(chosen, 1), 0);
    for k in
        select kind from wh_prompts
        where use = 'daily' and not retired and pack = 'general' and last_daily is null and kind <> all (kinds)
        group by kind order by count(*) desc, random() limit need
    loop
        select id into pid from wh_prompts
        where use = 'daily' and not retired and pack = 'general' and last_daily is null and kind = k.kind
        order by random() limit 1;
        chosen := chosen || pid;
        kinds := kinds || k.kind;
    end loop;

    -- not enough unused kinds left: the oldest-used prompts of other kinds
    need := 7 - coalesce(array_length(chosen, 1), 0);
    if need > 0 then
        raise warning 'whallion: the Daily pool is running out (% from used prompts on %)', need, p_day;
        for k in
            select x.id, x.kind from (
                select distinct on (kind) id, kind, last_daily from wh_prompts
                where use = 'daily' and not retired and pack = 'general' and kind <> all (kinds) and id <> all (chosen)
                order by kind, last_daily asc nulls first, random()) x
            order by x.last_daily asc nulls first, random() limit need
        loop
            chosen := chosen || k.id;
            kinds := kinds || k.kind;
        end loop;
    end if;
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

-- ------------------------------------------------------------
-- Approve a logged answer. It joins the bank as a reviewed answer.
-- If its prompt is in that day's Daily (today by default), it joins
-- the day's fixed table, and every dive that day whose answer to
-- that prompt has one of its keys is re-scored. The board follows,
-- because it's computed from the dives. Returns how many dives.
-- ------------------------------------------------------------

create or replace function public.wh_accept(
    p_prompt text, p_name text, p_aliases text[], p_keys text[], p_tier smallint,
    p_day date default (now() at time zone 'utc')::date
)
returns integer
language plpgsql security definer set search_path = public as $$
declare
    aid bigint;
    share numeric := wh_start_share(p_tier);
    pts integer := wh_points(p_tier);
    done integer := 0;
    i integer;
    e jsonb;
    r record;
begin
    insert into wh_answers (prompt_id, name, aliases, keys, tier, source)
    values (p_prompt, p_name, coalesce(p_aliases, '{}'), coalesce(p_keys, '{}'), p_tier, 'review')
    on conflict (prompt_id, name) do update set
        aliases = excluded.aliases, keys = excluded.keys, tier = excluded.tier, retired = false
    returning id into aid;
    update wh_unlisted set status = 'accepted' where prompt_id = p_prompt and key = any (p_keys);

    if not exists (select 1 from wh_days where day = p_day and p_prompt = any (prompts)) then
        return 0;
    end if;
    update wh_days set tiers = jsonb_set(tiers, array[p_prompt, aid::text], jsonb_build_object('t', p_tier, 's', share), true)
    where day = p_day and tiers ? p_prompt;

    for r in select id, answers, prompts from wh_dives
             where day = p_day and mode = 'daily' and p_prompt = any (prompts) for update
    loop
        i := array_position(r.prompts, p_prompt) - 1;
        e := r.answers -> i;
        if e is null or e ->> 'kind' <> 'unlisted' or not ((e ->> 'key') = any (p_keys)) then continue; end if;
        e := e || jsonb_build_object('kind', 'answer', 'answer_id', aid, 'name', p_name, 'tier', p_tier,
                                     'points', pts, 'share', share, 'approved', true);
        update wh_dives set
            answers = jsonb_set(answers, array[i::text], e),
            depth = depth + pts,
            rarest = least(coalesce(rarest, share), share),
            version = version + 1
        where id = r.id;
        done := done + 1;
    end loop;
    update wh_answers set n = n + done where id = aid;
    return done;
end $$;

-- Reject a logged answer: it becomes one of the prompt's "not" words,
-- so it's never logged again.
create or replace function public.wh_reject(p_prompt text, p_key text)
returns void
language plpgsql security definer set search_path = public as $$
begin
    insert into wh_marks (prompt_id, kind, word)
    select prompt_id, 'not', example from wh_unlisted where prompt_id = p_prompt and key = p_key
    on conflict do nothing;
    update wh_unlisted set status = 'rejected' where prompt_id = p_prompt and key = p_key;
end $$;

-- ------------------------------------------------------------
-- What the edge function uses during a dive.
-- ------------------------------------------------------------

-- today's network salt; yesterday's stays one more day, then goes
create or replace function public.wh_salt_for(p_day date)
returns text
language plpgsql security definer set search_path = public as $$
declare s text;
begin
    insert into wh_salt (day, salt)
    values (p_day, replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
    on conflict (day) do nothing;
    delete from wh_salt where day < p_day - 1;
    select salt into s from wh_salt where day = p_day;
    return s;
end $$;

create or replace function public.wh_player(p_key_hash text)
returns table (id uuid, name text)
language plpgsql security definer set search_path = public as $$
begin
    insert into wh_players (key_hash) values (p_key_hash) on conflict (key_hash) do nothing;
    return query select p.id, p.name::text from wh_players p where p.key_hash = p_key_hash;
end $$;

-- your dive for a day: made on first call, the same one after that.
-- A network that has started p_net_cap dives today gets the rest flagged.
create or replace function public.wh_open_dive(p_player uuid, p_day date, p_net text, p_net_cap integer, p_now timestamptz)
returns setof public.wh_dives
language plpgsql security definer set search_path = public as $$
begin
    insert into wh_dives (player_id, day, prompts, net, flagged, issued_at, started_at, touched_at)
    select p_player, d.day, d.prompts, p_net,
           case when p_net is not null and (select count(*) from wh_dives x where x.day = p_day and x.net = p_net) >= p_net_cap
                then 'network' end,
           p_now, p_now, p_now
    from wh_days d where d.day = p_day
    on conflict (player_id, mode, day) do nothing;
    return query select * from wh_dives where player_id = p_player and day = p_day and mode = 'daily';
end $$;

-- save a dive if nobody saved it since it was read (version), and in
-- the same step count the answer or log an unlisted one
create or replace function public.wh_save_dive(
    p_id uuid, p_version integer, p_step smallint, p_issued_at timestamptz, p_tried text,
    p_answers jsonb, p_depth integer, p_rarest real, p_total_ms integer, p_finished boolean,
    p_flag text, p_now timestamptz, p_count bigint, p_log_prompt text, p_log_key text, p_log_example text
)
returns integer
language plpgsql security definer set search_path = public as $$
declare v integer;
begin
    update wh_dives set
        step = p_step, issued_at = p_issued_at, tried = p_tried, answers = p_answers, depth = p_depth,
        rarest = p_rarest, total_ms = p_total_ms, touched_at = p_now,
        finished_at = case when p_finished and finished_at is null then p_now else finished_at end,
        flagged = coalesce(flagged, p_flag), version = version + 1
    where id = p_id and version = p_version
    returning version into v;
    if v is null then return null; end if;
    if p_count is not null then
        update wh_answers set n = n + 1 where id = p_count;
    end if;
    if p_log_key is not null and p_log_key <> '' then
        insert into wh_unlisted (prompt_id, key, example, first_seen, last_seen)
        values (p_log_prompt, p_log_key, left(p_log_example, 80), p_now, p_now)
        on conflict (prompt_id, key) do update set count = wh_unlisted.count + 1, last_seen = excluded.last_seen;
    end if;
    return v;
end $$;

-- prompts with their answers (tiers from that day's fixed table) and
-- words; p_ids is a JSON array of prompt ids, in the order wanted
create or replace function public.wh_bundle(p_ids jsonb, p_day date)
returns jsonb
language sql stable security definer set search_path = public as $$
    with ids as (select array(select jsonb_array_elements_text(p_ids)) as a)
    select coalesce(jsonb_agg(jsonb_build_object(
        'id', p.id, 'text', p.text, 'kind', p.kind,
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

-- the day's board: named players' finished dives, deepest first; ties go
-- to the rarest single answer, then the faster total time
create or replace function public.wh_board(p_day date, p_limit integer)
returns table (player_id uuid, name text, depth integer, marks jsonb)
language sql stable security definer set search_path = public as $$
    select d.player_id, p.name::text, d.depth,
           (select coalesce(jsonb_agg(coalesce((e ->> 'tier')::int, 0)), '[]') from jsonb_array_elements(d.answers) e)
    from wh_dives d join wh_players p on p.id = d.player_id
    where d.day = p_day and d.mode = 'daily' and d.finished_at is not null and p.name is not null
    order by d.depth desc, d.rarest asc nulls last, d.total_ms asc, d.finished_at asc
    limit p_limit;
$$;

-- your place that day, counting named players and you
create or replace function public.wh_place(p_day date, p_player uuid)
returns integer
language sql stable security definer set search_path = public as $$
    select x.r::integer from (
        select d.player_id, row_number() over (order by d.depth desc, d.rarest asc nulls last, d.total_ms asc, d.finished_at asc) as r
        from wh_dives d join wh_players p on p.id = d.player_id
        where d.day = p_day and d.mode = 'daily' and d.finished_at is not null and (p.name is not null or d.player_id = p_player)
    ) x where x.player_id = p_player;
$$;

-- pick or change your board name; someone else's raises unique_violation (23505)
create or replace function public.wh_set_name(p_key_hash text, p_name text)
returns void
language plpgsql security definer set search_path = public as $$
begin
    update wh_players set name = p_name where key_hash = p_key_hash;
end $$;

-- ------------------------------------------------------------
-- Only the service role (the edge function) may call any of this.
-- ------------------------------------------------------------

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

-- the id sequences too: Supabase's default grants would give them to anon
do $$
declare s regclass;
begin
    for s in select c.oid::regclass from pg_class c join pg_namespace n on n.oid = c.relnamespace
             where n.nspname = 'public' and c.relkind = 'S' and c.relname like 'wh\_%'
    loop
        execute format('revoke all on sequence %s from public, anon, authenticated', s);
        execute format('grant usage, select on sequence %s to service_role', s);
    end loop;
end $$;
