-- ============================================================
-- Whallion milestone C: the 1v1, best of 3.
--
-- Only adds: two new tables and their functions, and a new cleanup
-- trigger on wh_days. Two things widen and still do everything they
-- did: wh_claims' source check and wh_claim also take 'duel'.
-- The Daily's and Unlimited's tables and functions don't change.
--
-- A 1v1 (wh_duels) holds its two players, its 21 prompts (round 1
-- is 1-7, round 2 is 8-14, round 3 is 15-21), its 48 hours and its
-- result. Each player's round is a row in wh_duel_rounds, with the
-- same columns as an Unlimited run. Which round a player may play,
-- who wins and what it pays are worked out by the function; the
-- database keeps each step atomic (one round per player, one guest,
-- one ending, one Discord post).
-- ============================================================

create table if not exists public.wh_duels (
    id          uuid primary key default gen_random_uuid(),   -- also the link's id: random, unguessable
    mode        text not null default 'anytime' check (mode in ('anytime')),   -- a live (same-time) mode can come later
    host_id     uuid not null references public.wh_players (id) on delete cascade,
    guest_id    uuid references public.wh_players (id) on delete cascade,
    day         date not null,                         -- the UTC day it was made (limits, cleanup)
    prompts     text[] not null,                       -- 21: 7 per round
    net         text,
    created_at  timestamptz not null default now(),
    expires_at  timestamptz not null,
    joined_at   timestamptz,
    ended_at    timestamptz,
    how         text check (how in ('played', 'time', 'expired', 'unjoined')),
    winner_id   uuid,
    host_wins   smallint not null default 0,
    guest_wins  smallint not null default 0,
    posted_at   timestamptz,                           -- when its Discord post was decided
    posted      boolean not null default false         -- and whether it went out (false: over the hourly cap)
);
create index if not exists wh_duels_host on public.wh_duels (host_id);
create index if not exists wh_duels_guest on public.wh_duels (guest_id);
create index if not exists wh_duels_net on public.wh_duels (day, net);
create index if not exists wh_duels_posted on public.wh_duels (posted_at) where posted;

create table if not exists public.wh_duel_rounds (
    id          uuid primary key default gen_random_uuid(),
    duel_id     uuid not null references public.wh_duels (id) on delete cascade,
    round       smallint not null check (round between 1 and 3),
    player_id   uuid not null references public.wh_players (id) on delete cascade,
    day         date not null,                         -- the UTC day it started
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
    flagged     text,                                  -- 'fast'
    version     integer not null default 0,
    unique (duel_id, round, player_id)                 -- a round once per player, even with two tabs
);
create index if not exists wh_duel_rounds_player on public.wh_duel_rounds (player_id);

alter table public.wh_duels       enable row level security;
alter table public.wh_duel_rounds enable row level security;
revoke all on public.wh_duels, public.wh_duel_rounds from public, anon, authenticated;
grant select, insert, update, delete on public.wh_duels, public.wh_duel_rounds to service_role;

-- Pearls for a 1v1: the claims table and wh_claim also take 'duel' (widened, nothing else changes)
alter table public.wh_claims drop constraint if exists wh_claims_source_check;
alter table public.wh_claims add constraint wh_claims_source_check check (source in ('daily', 'unlimited', 'duel'));

create or replace function public.wh_claim(p_player uuid, p_source text, p_ref uuid, p_day date, p_pearls integer, p_cap integer)
returns table (id uuid, pearls integer)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare c wh_claims%rowtype; paid integer;
begin
    if p_source not in ('daily', 'unlimited', 'duel') then raise exception 'whallion: unknown claim source'; end if;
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

-- Make a challenge: 21 prompts, 3 rounds of 7, from General and Ocean
-- (never that day's Daily prompts, no prompt twice). Each round takes
-- 7 different kinds and master lists not used elsewhere in the 1v1
-- where it can, then any unused master list, then anything; at most
-- one letter prompt a round. A player can have p_open_cap challenges
-- nobody has accepted yet; a network can make p_net_cap a day.
create or replace function public.wh_duel_new(p_host uuid, p_day date, p_net text, p_net_cap integer, p_open_cap integer, p_now timestamptz, p_ends timestamptz)
returns setof public.wh_duels
language plpgsql security definer set search_path = public as $$
declare
    d wh_duels%rowtype;
    chosen text[] := '{}';
    masters text[] := '{}';
    rnd text[];
    kinds text[];
    letters integer;
    c record;
begin
    perform pg_advisory_xact_lock(hashtext('wh_duel:' || p_host::text));
    if p_net is not null and (select count(*) from wh_duels x where x.day = p_day and x.net = p_net) >= p_net_cap then
        raise exception 'whallion: network limit';
    end if;
    if (select count(*) from wh_duels x
        where x.host_id = p_host and x.guest_id is null and x.ended_at is null and x.expires_at > p_now) >= p_open_cap then
        raise exception 'whallion: too many open challenges';
    end if;
    for r in 1..3 loop
        rnd := '{}'; kinds := '{}'; letters := 0;
        for pass in 1..3 loop
            exit when coalesce(array_length(rnd, 1), 0) >= 7;
            for c in
                select p.id, p.kind, p.letter,
                       case when p.letter is not null then regexp_replace(p.id, '-[a-z]$', '') else p.id end as master
                from wh_prompts p
                where p.pack in ('general', 'ocean') and not p.retired and (p.last_daily is null or p.last_daily < p_day)
                  and p.id <> all (chosen) and p.id <> all (rnd)
                order by random()
            loop
                exit when coalesce(array_length(rnd, 1), 0) >= 7;
                continue when c.letter is not null and letters >= 1;
                continue when pass = 1 and (c.kind = any (kinds) or c.master = any (masters));
                continue when pass = 2 and c.master = any (masters);
                rnd := rnd || c.id;
                kinds := kinds || c.kind;
                masters := masters || c.master;
                if c.letter is not null then letters := letters + 1; end if;
            end loop;
        end loop;
        if coalesce(array_length(rnd, 1), 0) < 7 then raise exception 'whallion: fewer than 21 prompts for a 1v1'; end if;
        chosen := chosen || rnd;
    end loop;
    insert into wh_duels (host_id, day, prompts, net, created_at, expires_at)
    values (p_host, p_day, chosen, p_net, p_now, p_ends)
    returning * into d;
    return next d;
end $$;

-- Accept a challenge: the first other player, while it's open and inside its 48 hours.
-- Returns the 1v1, or nothing if it couldn't be taken.
create or replace function public.wh_duel_join(p_duel uuid, p_guest uuid, p_now timestamptz)
returns setof public.wh_duels
language sql security definer set search_path = public as $$
    update wh_duels set guest_id = p_guest, joined_at = p_now
    where id = p_duel and guest_id is null and host_id <> p_guest and ended_at is null and expires_at > p_now
    returning *;
$$;

-- Start (or resume) a player's round with that round's 7 prompts. Which round they
-- may play is the function's call; this only makes sure they're in the 1v1 and that
-- each player has each round once. Its prompts count as seen for Unlimited.
create or replace function public.wh_round_open(p_duel uuid, p_player uuid, p_round integer, p_day date, p_now timestamptz)
returns setof public.wh_duel_rounds
language plpgsql security definer set search_path = public as $$
declare d wh_duels%rowtype; ids text[]; made integer;
begin
    select * into d from wh_duels where id = p_duel;
    if not found or (p_player <> d.host_id and p_player is distinct from d.guest_id) then
        raise exception 'whallion: not in this 1v1';
    end if;
    if p_round is null or p_round not between 1 and 3 then raise exception 'whallion: no such round'; end if;
    ids := d.prompts[(p_round - 1) * 7 + 1 : p_round * 7];
    insert into wh_duel_rounds (duel_id, round, player_id, day, prompts, issued_at, started_at, touched_at)
    values (p_duel, p_round, p_player, p_day, ids, p_now, p_now, p_now)
    on conflict (duel_id, round, player_id) do nothing;
    get diagnostics made = row_count;
    if made > 0 then
        insert into wh_seen (player_id, prompt_id, seen_at)
        select p_player, x, p_now from unnest(ids) x
        on conflict (player_id, prompt_id) do update set seen_at = excluded.seen_at;
    end if;
    return query select * from wh_duel_rounds r where r.duel_id = p_duel and r.round = p_round and r.player_id = p_player;
end $$;

-- Save a round if nobody saved it since it was read; an unlisted answer is logged for
-- review. Rarity counts, the Daily, Unlimited and the Unlimited count never change here.
-- The 1v1's row is locked first, so a save and the call that ends the 1v1 never overlap:
-- once the 1v1 has ended, its rounds can't change (-1).
create or replace function public.wh_save_round(
    p_id uuid, p_version integer, p_step smallint, p_issued_at timestamptz, p_tried text,
    p_answers jsonb, p_depth integer, p_rarest real, p_total_ms integer, p_finished boolean,
    p_flag text, p_now timestamptz, p_log_prompt text, p_log_key text, p_log_example text
)
returns integer
language plpgsql security definer set search_path = public as $$
declare v integer; d uuid;
begin
    select r.duel_id into d from wh_duel_rounds r where r.id = p_id;
    if d is null then return null; end if;
    perform 1 from wh_duels where id = d and ended_at is null for update;
    if not found then return -1; end if;
    update wh_duel_rounds set
        step = p_step, issued_at = p_issued_at, tried = p_tried, answers = p_answers, depth = p_depth,
        rarest = p_rarest, total_ms = p_total_ms, touched_at = p_now,
        finished_at = case when p_finished and finished_at is null then p_now else finished_at end,
        flagged = coalesce(flagged, p_flag), version = version + 1
    where id = p_id and version = p_version
    returning version into v;
    if v is null then return null; end if;
    if p_log_key is not null and p_log_key <> '' then
        insert into wh_unlisted (prompt_id, key, example, first_seen, last_seen)
        values (p_log_prompt, p_log_key, left(p_log_example, 80), p_now, p_now)
        on conflict (prompt_id, key) do update set count = wh_unlisted.count + 1, last_seen = excluded.last_seen;
    end if;
    return v;
end $$;

-- End a 1v1 with its result, once: true only for the call that ended it. The result was
-- worked out from p_finished finished rounds (null: don't check); if a round has finished
-- since, it's out of date and nothing changes (false), so the caller works it out again.
create or replace function public.wh_duel_end(p_duel uuid, p_winner uuid, p_host_wins integer, p_guest_wins integer, p_how text, p_now timestamptz, p_finished integer)
returns boolean
language plpgsql security definer set search_path = public as $$
begin
    if p_how is null or p_how not in ('played', 'time', 'expired', 'unjoined') then raise exception 'whallion: unknown how'; end if;
    perform 1 from wh_duels where id = p_duel and ended_at is null for update;
    if not found then return false; end if;
    if p_finished is not null
       and (select count(*) from wh_duel_rounds where duel_id = p_duel and finished_at is not null) <> p_finished then
        return false;
    end if;
    update wh_duels set ended_at = p_now, winner_id = p_winner, host_wins = p_host_wins, guest_wins = p_guest_wins, how = p_how
    where id = p_duel and ended_at is null;
    return found;
end $$;

-- The Discord post: decided once per ended 1v1. True means post it now; false means it was
-- decided already, or p_hour_cap posts went out in the last hour (then it's never posted).
create or replace function public.wh_duel_post(p_duel uuid, p_now timestamptz, p_hour_cap integer)
returns boolean
language plpgsql security definer set search_path = public as $$
declare n integer; go boolean;
begin
    perform pg_advisory_xact_lock(hashtext('wh_duel_post'));
    select count(*) into n from wh_duels where posted and posted_at > p_now - interval '1 hour';
    go := n < p_hour_cap;
    update wh_duels set posted_at = p_now, posted = go where id = p_duel and posted_at is null and ended_at is not null;
    if not found then return false; end if;
    return go;
end $$;

-- A player's 1v1s for the home screen: open ones and those that ended in the last day,
-- newest first. The other player's name ("A whale" if hidden), how many rounds each
-- has finished and, once it's over, the result.
create or replace function public.wh_duel_list(p_player uuid, p_now timestamptz, p_limit integer)
returns jsonb
language sql stable security definer set search_path = public as $$
    select coalesce(jsonb_agg(to_jsonb(x) order by x.created desc), '[]')
    from (
        select d.id, d.created_at as created, d.expires_at, d.ended_at, d.how,
               d.host_id = p_player as host,
               case when d.winner_id is null then null else d.winner_id = p_player end as won,
               case when d.host_id = p_player then d.host_wins else d.guest_wins end as mine_wins,
               case when d.host_id = p_player then d.guest_wins else d.host_wins end as their_wins,
               case when o.id is null then null when o.hidden then 'A whale' else o.name::text end as them,
               (select count(*)::int from wh_duel_rounds r where r.duel_id = d.id and r.player_id = p_player and r.finished_at is not null) as mine,
               (select count(*)::int from wh_duel_rounds r where r.duel_id = d.id and r.player_id = o.id and r.finished_at is not null) as theirs
        from wh_duels d
        left join wh_players o on o.id = case when d.host_id = p_player then d.guest_id else d.host_id end
        where (d.host_id = p_player or d.guest_id = p_player)
          and (d.ended_at is null or d.ended_at > p_now - interval '1 day')
        order by d.created_at desc
        limit p_limit
    ) x;
$$;

-- The daily cleanup for 1v1s (a second trigger on wh_days, next to wh_cleanup): 1v1s
-- older than 30 days go with their rounds, and challenges nobody accepted go a day
-- after their 48 hours. Claims already go after 30 days (wh_cleanup).
create or replace function public.wh_cleanup_duels()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
    delete from wh_duels where day < new.day - 30 or (guest_id is null and expires_at < new.day - 1);
    return null;
end;
$$;

drop trigger if exists wh_days_cleanup_duels on public.wh_days;
create trigger wh_days_cleanup_duels after insert on public.wh_days
    for each row execute function public.wh_cleanup_duels();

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
