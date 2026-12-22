-- ============================================================
-- Whale 2048 contests, and game tickets that don't give the
-- tiles away.
--
-- Only adds: new columns on w2_runs, new tables, new functions
-- (the ones the live function calls keep their names and stay
-- as they are). No old row is changed or removed, and the
-- all-time board (w2_board) works exactly as before.
--
--   w2_runs.deck_key   a game's secret: its tiles are made from it
--                      by the edge function, a few at a time. It
--                      never leaves the server.
--   w2_contests        name, start, end, and the review line
--   w2_entries         one row per game in a contest: the score it
--                      had when the contest ended, and whether it's
--                      shown, held for review, approved or rejected
--   w2_outs            players disqualified from a contest
--   w2_admin_fails     sign-in tries on the contest admin page
--
-- Every new function takes the time (p_now) from the edge function,
-- so tickets, contests and tests all run on one clock. As before,
-- nothing here can be read, written or called from a browser: RLS is
-- on, every grant is revoked, and only the service role gets in.
-- Mistakes an admin can fix are raised as W2ADM, with words to show.
-- ============================================================

alter table public.w2_runs add column if not exists deck_key text
    check (deck_key is null or deck_key ~ '^[0-9a-f]{64}$');
alter table public.w2_runs add column if not exists touched_at timestamptz;

create table if not exists public.w2_contests (
    id           uuid primary key default gen_random_uuid(),
    name         text not null check (char_length(name) between 3 and 60 and name !~ '[<>&"]'),
    starts_at    timestamptz not null,
    ends_at      timestamptz not null,
    review_at    integer not null default 20000 check (review_at > 0),
    created_at   timestamptz not null default now(),
    cancelled_at timestamptz,
    check (ends_at > starts_at)
);

create index if not exists w2_contests_ends on public.w2_contests (ends_at desc);

create table if not exists public.w2_entries (
    contest_id  uuid not null references public.w2_contests (id) on delete cascade,
    run_id      uuid not null references public.w2_runs (id) on delete cascade,
    player_id   uuid not null references public.w2_players (id) on delete cascade,
    name        text,                                  -- the player's name in this contest; null until they pick one
    score       integer not null,
    top         integer not null,
    saved_at    timestamptz not null,                  -- when this score was reached (ties: earlier is ahead)
    last_at     timestamptz not null,                  -- the last save inside the contest
    moves_n     integer not null,                      -- how many moves that save had
    gaps        text not null default '',              -- the page's times between moves, for the replay
    status      text not null check (status in ('ok', 'held', 'approved', 'rejected')),
    why         jsonb not null default '{}',           -- { reasons, line, grew, undone, out }
    decided_at  timestamptz,
    primary key (contest_id, run_id)
);

create index if not exists w2_entries_board on public.w2_entries (contest_id, status, score desc);
create index if not exists w2_entries_player on public.w2_entries (contest_id, player_id);
create index if not exists w2_entries_run on public.w2_entries (run_id);

create table if not exists public.w2_outs (
    contest_id  uuid not null references public.w2_contests (id) on delete cascade,
    player_id   uuid not null references public.w2_players (id) on delete cascade,
    at          timestamptz not null default now(),
    primary key (contest_id, player_id)
);

create table if not exists public.w2_admin_fails (
    hour   timestamptz not null,
    net    text not null,                              -- a keyed hash of the address, or '*' for everyone
    count  integer not null default 0,
    primary key (hour, net)
);

alter table public.w2_contests    enable row level security;
alter table public.w2_entries     enable row level security;
alter table public.w2_outs        enable row level security;
alter table public.w2_admin_fails enable row level security;
revoke all on public.w2_contests, public.w2_entries, public.w2_outs, public.w2_admin_fails from public, anon, authenticated;
grant select, insert, update, delete on public.w2_contests, public.w2_entries, public.w2_outs, public.w2_admin_fails to service_role;

-- ------------------------------------------------------------
-- The contest running at a moment (they never overlap), and each
-- player's best shown game in a contest with its place.
-- ------------------------------------------------------------

create or replace function public.w2_running(p_now timestamptz)
returns setof public.w2_contests
language sql stable security definer set search_path = public as $$
    select * from w2_contests c
    where c.cancelled_at is null and c.starts_at <= p_now and c.ends_at > p_now
    order by c.starts_at limit 1;
$$;

create or replace function public.w2_ranked(p_contest uuid)
returns table (player_id uuid, name text, score integer, top integer, rank bigint)
language sql stable security definer set search_path = public as $$
    select b.player_id, b.name, b.score, b.top, row_number() over (order by b.score desc, b.saved_at, b.player_id)
    from (select distinct on (e.player_id) e.player_id, e.name, e.score, e.top, e.saved_at
          from w2_entries e
          where e.contest_id = p_contest and e.status in ('ok', 'approved') and e.name is not null
          order by e.player_id, e.score desc, e.saved_at) b;
$$;

-- ------------------------------------------------------------
-- A new game: as w2_start, but with a deck key instead of a seed.
-- ------------------------------------------------------------

create or replace function public.w2_start_v2(p_key_hash text, p_deck_key text, p_version integer, p_hourly_cap integer, p_now timestamptz)
returns table (run_id uuid)
language plpgsql security definer set search_path = public as $$
declare
    pid uuid;
    recent integer;
begin
    if p_deck_key is null then raise exception 'no deck key'; end if;
    insert into w2_players (key_hash) values (p_key_hash) on conflict (key_hash) do nothing;
    select id into pid from w2_players where key_hash = p_key_hash;

    select count(*) into recent from w2_runs r
        where r.player_id = pid and r.started_at > p_now - interval '1 hour';
    if recent >= p_hourly_cap then
        raise exception 'too many games this hour';
    end if;

    delete from w2_runs r where r.moves = '' and r.started_at < p_now - interval '30 days';
    delete from w2_players p where p.name is null and p.created_at < p_now - interval '30 days'
        and not exists (select 1 from w2_runs r where r.player_id = p.id);

    return query insert into w2_runs (player_id, seed, version, deck_key, started_at, touched_at)
        values (pid, 0, p_version, p_deck_key, p_now, p_now) returning w2_runs.id;
end $$;

-- ------------------------------------------------------------
-- Save a replayed game. The run and the all-time board follow
-- w2_save's rules (once flagged, a game now stays flagged). Then,
-- if a contest is running and this game started inside it, the
-- game's contest entry: shown, or held for review when the checks
-- flagged it, when it's at or over the review line, or when it grew
-- after it was approved. A rejected game stays rejected.
-- ------------------------------------------------------------

create or replace function public.w2_save_v2(
    p_run uuid, p_player uuid, p_moves text, p_score integer, p_top integer,
    p_final boolean, p_suspect boolean, p_tells jsonb, p_gaps text, p_now timestamptz
)
returns table (best integer, top integer, rank bigint, named boolean, contest jsonb)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
    r w2_runs%rowtype;
    pl w2_players%rowtype;
    c w2_contests%rowtype;
    e w2_entries%rowtype;
    is_out boolean;
    grew boolean;
    st text;
    mine jsonb;
begin
    select * into r from w2_runs where id = p_run and player_id = p_player for update;
    if not found or r.finished_at is not null then
        raise exception 'game already over or not yours';
    end if;
    if left(p_moves, char_length(r.moves)) <> r.moves then
        raise exception 'not the same game';
    end if;
    update w2_runs set
        moves = p_moves, score = p_score, top = p_top,
        suspect = suspect or p_suspect, tells = p_tells, saved_at = p_now, touched_at = p_now,
        finished_at = case when p_final then p_now else null end
    where id = p_run returning * into r;

    select * into pl from w2_players where id = p_player;
    if pl.name is not null and not r.suspect and p_score > 0 then
        insert into w2_board as b (player_id, name, avatar, image, score, top, run_id, updated_at)
        values (pl.id, pl.name::text, pl.avatar, pl.image, p_score, p_top, r.id, p_now)
        on conflict (player_id) do update set
            name = excluded.name, avatar = excluded.avatar, image = excluded.image,
            score = excluded.score, top = excluded.top, run_id = excluded.run_id, updated_at = excluded.updated_at
        where b.score < excluded.score;
    end if;

    select * into c from w2_running(p_now);
    if c.id is not null and r.version >= 2 and r.started_at >= c.starts_at and p_score > 0 then
        select * into e from w2_entries where contest_id = c.id and run_id = r.id for update;
        is_out := exists (select 1 from w2_outs o where o.contest_id = c.id and o.player_id = pl.id);
        grew := coalesce(e.status = 'approved' and p_score > e.score, false) or coalesce((e.why ->> 'grew')::boolean, false);
        st := case
            when is_out or e.status = 'rejected' then 'rejected'
            when e.status = 'approved' and p_score <= e.score then 'approved'
            when r.suspect or p_score >= c.review_at or grew or coalesce((e.why ->> 'undone')::boolean, false) then 'held'
            else 'ok' end;
        insert into w2_entries as x (contest_id, run_id, player_id, name, score, top, saved_at, last_at, moves_n, gaps, status, why)
        values (c.id, r.id, pl.id, pl.name::text, p_score, p_top, p_now, p_now, char_length(p_moves), coalesce(p_gaps, ''), st,
                jsonb_build_object('reasons', coalesce(p_tells -> 'reasons', '[]'), 'line', p_score >= c.review_at, 'grew', false, 'undone', false, 'out', is_out))
        on conflict (contest_id, run_id) do update set
            name = excluded.name, top = excluded.top, last_at = excluded.last_at, moves_n = excluded.moves_n, gaps = excluded.gaps,
            saved_at = case when excluded.score > x.score then excluded.saved_at else x.saved_at end,
            score = excluded.score, status = excluded.status,
            why = excluded.why || jsonb_build_object('grew', grew, 'undone', coalesce((x.why ->> 'undone')::boolean, false)),
            decided_at = case when excluded.status = 'rejected' then coalesce(x.decided_at, p_now)
                              when excluded.status = 'approved' then x.decided_at end;
        mine := jsonb_build_object('id', c.id, 'status', st, 'rank', (select w.rank from w2_ranked(c.id) w where w.player_id = pl.id));
    end if;

    return query
    select s.best, s.top, s.rank, pl.name is not null, mine
    from (select 1) one left join lateral w2_standing(p_player) s on true;
end $$;

-- a ticket that timed out: the game ends at its last save, with the score it had
create or replace function public.w2_close(p_run uuid, p_player uuid)
returns void
language sql security definer set search_path = public as $$
    update w2_runs set finished_at = coalesce(touched_at, saved_at, started_at),
                       tells = coalesce(tells, '{}'::jsonb) || '{"expired": true}'::jsonb
    where id = p_run and player_id = p_player and finished_at is null;
$$;

-- ------------------------------------------------------------
-- Pick (or change) your name and avatar: as w2_claim, but while you
-- have a game in the running contest your name can't change (your
-- first one is always fine), and it follows onto the contest board.
-- ------------------------------------------------------------

create or replace function public.w2_claim_v2(p_key_hash text, p_name text, p_avatar jsonb, p_image text, p_now timestamptz)
returns table (best integer, top integer, rank bigint)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
    pl w2_players%rowtype;
    r w2_runs%rowtype;
    c w2_contests%rowtype;
begin
    insert into w2_players (key_hash) values (p_key_hash) on conflict (key_hash) do nothing;
    select * into pl from w2_players where key_hash = p_key_hash for update;
    select * into c from w2_running(p_now);
    -- (not ::citext: that type may live in a schema this function doesn't search)
    if c.id is not null and pl.name is not null and lower(pl.name::text) <> lower(p_name)
       and exists (select 1 from w2_entries e where e.contest_id = c.id and e.player_id = pl.id and e.status <> 'rejected') then
        raise exception 'name locked until %', to_char(c.ends_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
    end if;
    update w2_players set name = p_name, avatar = p_avatar, image = p_image
        where id = pl.id returning * into pl;
    if c.id is not null then
        update w2_entries set name = pl.name::text where contest_id = c.id and player_id = pl.id;
    end if;

    update w2_board set name = pl.name::text, avatar = pl.avatar, image = pl.image where player_id = pl.id;
    if not found then
        select * into r from w2_runs x
            where x.player_id = pl.id and not x.suspect and x.score > 0
            order by x.score desc, x.saved_at asc limit 1;
        if found then
            insert into w2_board (player_id, name, avatar, image, score, top, run_id, updated_at)
            values (pl.id, pl.name::text, pl.avatar, pl.image, r.score, r.top, r.id, coalesce(r.saved_at, p_now));
        end if;
    end if;

    return query select s.best, s.top, s.rank from w2_standing(pl.id) s;
end $$;

-- ------------------------------------------------------------
-- What the game page shows: the running contest; otherwise the one
-- that ended last, for 7 days; otherwise the next one. With its
-- board (each player's best shown game), how many scores still wait
-- for a review, and where you stand.
-- ------------------------------------------------------------

create or replace function public.w2_contest_view(p_key_hash text, p_size integer, p_now timestamptz)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
    c w2_contests%rowtype;
    n w2_contests%rowtype;
    pl w2_players%rowtype;
    v_state text;
    v_rows jsonb := '[]';
    v_held integer := 0;
    v_you jsonb;
    seen record;
    waiting integer;
begin
    select * into c from w2_running(p_now);
    if c.id is null then
        select * into c from w2_contests x where x.cancelled_at is null and x.ends_at <= p_now and x.ends_at > p_now - interval '7 days'
            order by x.ends_at desc limit 1;
    end if;
    if c.id is null then
        select * into c from w2_contests x where x.cancelled_at is null and x.starts_at > p_now order by x.starts_at limit 1;
    end if;
    select * into n from w2_contests x where x.cancelled_at is null and x.starts_at > p_now and x.id is distinct from c.id
        order by x.starts_at limit 1;

    if c.id is not null then
        v_state := case when c.starts_at > p_now then 'upcoming' when c.ends_at > p_now then 'running' else 'ended' end;
        if p_key_hash is not null then select * into pl from w2_players p where p.key_hash = p_key_hash; end if;
        select coalesce(jsonb_agg(jsonb_build_object('name', w.name, 'avatar', p.avatar, 'image', p.image, 'score', w.score, 'top', w.top,
                                                     'you', coalesce(w.player_id = pl.id, false)) order by w.rank), '[]')
            into v_rows
            from w2_ranked(c.id) w join w2_players p on p.id = w.player_id where w.rank <= p_size;
        select count(*) into v_held from w2_entries e where e.contest_id = c.id and e.status = 'held' and e.name is not null;
        if pl.id is not null and exists (select 1 from w2_entries e where e.contest_id = c.id and e.player_id = pl.id and e.status <> 'rejected') then
            select w.rank, w.score into seen from w2_ranked(c.id) w where w.player_id = pl.id;
            select max(e.score) into waiting from w2_entries e where e.contest_id = c.id and e.player_id = pl.id and e.status = 'held';
            v_you := jsonb_build_object('rank', seen.rank, 'score', seen.score,
                'held', case when waiting > coalesce(seen.score, 0) then waiting end,
                'named', exists (select 1 from w2_entries e where e.contest_id = c.id and e.player_id = pl.id and e.name is not null));
        end if;
    end if;

    return jsonb_build_object('now', p_now,
        'contest', case when c.id is not null then jsonb_build_object('id', c.id, 'name', c.name, 'startsAt', c.starts_at, 'endsAt', c.ends_at, 'state', v_state) end,
        'next', case when n.id is not null then jsonb_build_object('id', n.id, 'name', n.name, 'startsAt', n.starts_at, 'endsAt', n.ends_at) end,
        'rows', v_rows, 'held', v_held, 'you', v_you);
end $$;

-- ------------------------------------------------------------
-- The admin page: contests
-- ------------------------------------------------------------

create or replace function public.w2_admin_contests(p_now timestamptz)
returns jsonb
language sql stable security definer set search_path = public as $$
    select coalesce(jsonb_agg(jsonb_build_object(
        'id', c.id, 'name', c.name, 'startsAt', c.starts_at, 'endsAt', c.ends_at, 'reviewAt', c.review_at,
        'state', case when c.cancelled_at is not null then 'cancelled' when c.starts_at > p_now then 'upcoming'
                      when c.ends_at > p_now then 'running' else 'ended' end,
        'players', (select count(distinct e.player_id) from w2_entries e where e.contest_id = c.id),
        'held', (select count(*) from w2_entries e where e.contest_id = c.id and e.status = 'held')) order by c.starts_at desc), '[]')
    from (select * from w2_contests order by starts_at desc limit 100) c;
$$;

-- a new contest (p_id null), or a change to one. p_starts null keeps the start.
create or replace function public.w2_admin_contest_put(p_id uuid, p_name text, p_starts timestamptz, p_ends timestamptz, p_review integer, p_now timestamptz)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
    c w2_contests%rowtype;
    nm text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
    a timestamptz := p_starts;
    other text;
begin
    perform pg_advisory_xact_lock(hashtext('w2_contests'));      -- one change at a time, so two can't slip past the overlap check
    if p_id is not null then
        select * into c from w2_contests where id = p_id for update;
        if not found then raise exception 'No such contest. Reload the page.' using errcode = 'W2ADM'; end if;
        if c.cancelled_at is not null then raise exception 'That contest was cancelled, so it can’t be changed.' using errcode = 'W2ADM'; end if;
        if c.ends_at <= p_now then raise exception 'That contest is over, so it can’t be changed.' using errcode = 'W2ADM'; end if;
        a := coalesce(p_starts, c.starts_at);
        if c.starts_at <= p_now and a <> c.starts_at then raise exception 'The contest has started, so its start can’t change.' using errcode = 'W2ADM'; end if;
    end if;
    if char_length(nm) < 3 or char_length(nm) > 60 or nm ~ '[<>&"]' then
        raise exception 'Give it a name of 3 to 60 characters, without < > & or ".' using errcode = 'W2ADM';
    end if;
    if a is null or p_ends is null then raise exception 'Pick a start and an end.' using errcode = 'W2ADM'; end if;
    if (p_id is null or a <> c.starts_at) and a < p_now - interval '5 minutes' then
        raise exception 'That start has already passed. Pick a later one.' using errcode = 'W2ADM';
    end if;
    if p_ends <= a then raise exception 'The end has to be after the start.' using errcode = 'W2ADM'; end if;
    if p_ends <= p_now then raise exception 'That end has already passed. To stop the contest, press End now.' using errcode = 'W2ADM'; end if;
    if p_ends - a < interval '1 hour' or p_ends - a > interval '744 hours' then
        raise exception 'A contest lasts from 1 hour to 31 days.' using errcode = 'W2ADM';
    end if;
    if p_review is null or p_review < 1 then raise exception 'The review line has to be 1 point or more.' using errcode = 'W2ADM'; end if;
    select x.name into other from w2_contests x
        where x.cancelled_at is null and x.id is distinct from p_id and x.starts_at < p_ends and x.ends_at > a
        order by x.starts_at limit 1;
    if other is not null then raise exception 'That overlaps “%”.', other using errcode = 'W2ADM'; end if;

    if p_id is null then
        insert into w2_contests (name, starts_at, ends_at, review_at, created_at) values (nm, a, p_ends, p_review, p_now) returning * into c;
    else
        update w2_contests set name = nm, starts_at = a, ends_at = p_ends, review_at = p_review where id = p_id returning * into c;
        -- the line applies to what's already there too
        update w2_entries e set
            status = case when e.score >= p_review then 'held' else 'ok' end,
            why = e.why || jsonb_build_object('line', e.score >= p_review)
        where e.contest_id = c.id
          and ((e.status = 'ok' and e.score >= p_review)
            or (e.status = 'held' and e.score < p_review and (e.why ->> 'line')::boolean
                and jsonb_array_length(e.why -> 'reasons') = 0
                and not (e.why ->> 'grew')::boolean and not (e.why ->> 'undone')::boolean));
    end if;
    return c.id;
end $$;

create or replace function public.w2_admin_contest_end(p_id uuid, p_now timestamptz)
returns void
language plpgsql security definer set search_path = public as $$
begin
    update w2_contests set ends_at = greatest(p_now, starts_at + interval '1 second')
        where id = p_id and cancelled_at is null and starts_at <= p_now and ends_at > p_now;
    if not found then raise exception 'That contest isn’t running. Reload the page.' using errcode = 'W2ADM'; end if;
end $$;

create or replace function public.w2_admin_contest_cancel(p_id uuid, p_now timestamptz)
returns void
language plpgsql security definer set search_path = public as $$
begin
    update w2_contests set cancelled_at = p_now where id = p_id and cancelled_at is null;
    if not found then raise exception 'That contest is already cancelled. Reload the page.' using errcode = 'W2ADM'; end if;
end $$;

-- ------------------------------------------------------------
-- The admin page: reviewing. p_status: held (biggest first), shown
-- (on the board, best first) or decided (latest first).
-- ------------------------------------------------------------

create or replace function public.w2_admin_entries(p_status text, p_contest uuid, p_limit integer, p_offset integer, p_now timestamptz)
returns jsonb
language sql stable security definer set search_path = public as $$
    with hit as (
        select e.*, row_number() over (order by case when p_status = 'decided' then e.decided_at end desc nulls last,
                                                e.score desc, e.saved_at, e.run_id) as i
        from w2_entries e
        where (p_contest is null or e.contest_id = p_contest)
          and e.status = any (case p_status when 'held' then array['held'] when 'shown' then array['ok', 'approved']
                                            when 'decided' then array['approved', 'rejected'] else '{}'::text[] end)
    )
    select jsonb_build_object('total', (select count(*) from hit), 'rows', coalesce((
        select jsonb_agg(jsonb_build_object(
            'contest', h.contest_id, 'contestName', c.name, 'run', h.run_id, 'player', h.player_id,
            'name', coalesce(h.name, p.name::text), 'avatar', p.avatar, 'image', p.image,
            'score', h.score, 'top', h.top, 'moves', h.moves_n,
            'startedAt', r.started_at, 'savedAt', h.last_at,
            'playedMs', round(extract(epoch from h.last_at - r.started_at) * 1000),
            'playing', r.finished_at is null and r.touched_at > p_now - interval '30 minutes' and c.ends_at > p_now,
            'status', h.status, 'why', h.why, 'decidedAt', h.decided_at,
            'out', exists (select 1 from w2_outs o where o.contest_id = h.contest_id and o.player_id = h.player_id)) order by h.i)
        from hit h join w2_contests c on c.id = h.contest_id join w2_players p on p.id = h.player_id join w2_runs r on r.id = h.run_id
        where h.i > p_offset and h.i <= p_offset + p_limit), '[]'));
$$;

-- approve (with the score you saw), reject, or undo (back to held)
create or replace function public.w2_admin_decide(p_contest uuid, p_run uuid, p_status text, p_score integer, p_now timestamptz)
returns void
language plpgsql security definer set search_path = public as $$
declare e w2_entries%rowtype;
begin
    select * into e from w2_entries where contest_id = p_contest and run_id = p_run for update;
    if not found or p_status is null or p_status not in ('approved', 'rejected', 'held') then
        raise exception 'No such score. Reload the list.' using errcode = 'W2ADM';
    end if;
    if p_status <> 'rejected' and exists (select 1 from w2_outs o where o.contest_id = p_contest and o.player_id = e.player_id) then
        raise exception 'This player is disqualified from the contest. Let them back in first.' using errcode = 'W2ADM';
    end if;
    if p_status = 'approved' and p_score is distinct from e.score then
        raise exception 'This score has changed since the list loaded. Reload the list and look again.' using errcode = 'W2ADM';
    end if;
    update w2_entries set status = p_status,
        decided_at = case when p_status = 'held' then null else p_now end,
        why = why || jsonb_build_object('undone', p_status = 'held', 'grew', false)
    where contest_id = p_contest and run_id = p_run;
end $$;

-- keep all of a player's games off a contest, later ones too (p_out), or let them back in
create or replace function public.w2_admin_disqualify(p_contest uuid, p_player uuid, p_out boolean, p_now timestamptz)
returns void
language plpgsql security definer set search_path = public as $$
begin
    if not exists (select 1 from w2_entries where contest_id = p_contest and player_id = p_player) then
        raise exception 'No such player in this contest. Reload the list.' using errcode = 'W2ADM';
    end if;
    if p_out then
        insert into w2_outs (contest_id, player_id, at) values (p_contest, p_player, p_now) on conflict do nothing;
        update w2_entries set status = 'rejected', decided_at = p_now, why = why || '{"out": true}'
            where contest_id = p_contest and player_id = p_player and status <> 'rejected';
    else
        delete from w2_outs where contest_id = p_contest and player_id = p_player;
        update w2_entries set status = 'held', decided_at = null, why = why || '{"out": false, "undone": true}'
            where contest_id = p_contest and player_id = p_player and status = 'rejected' and (why ->> 'out')::boolean;
    end if;
end $$;

-- a game as it stood in the contest, for the replay (the deck key goes to the edge function only)
create or replace function public.w2_admin_run(p_contest uuid, p_run uuid)
returns jsonb
language sql stable security definer set search_path = public as $$
    select jsonb_build_object('version', r.version, 'deckKey', r.deck_key, 'moves', left(r.moves, e.moves_n), 'gaps', e.gaps, 'score', e.score)
    from w2_entries e join w2_runs r on r.id = e.run_id
    where e.contest_id = p_contest and e.run_id = p_run;
$$;

-- ------------------------------------------------------------
-- Signing in: every try counts first (for its network and for
-- everyone), a right password gives it back.
-- ------------------------------------------------------------

create or replace function public.w2_admin_attempt(p_net text, p_hour timestamptz, p_per_net integer, p_total integer)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
    h timestamptz := date_trunc('hour', p_hour at time zone 'utc') at time zone 'utc';
    mine integer;
    everyone integer;
begin
    delete from w2_admin_fails where hour < h - interval '1 day';
    insert into w2_admin_fails (hour, net, count) values (h, coalesce(p_net, 'unknown'), 1)
    on conflict (hour, net) do update set count = w2_admin_fails.count + 1
    returning count into mine;
    insert into w2_admin_fails (hour, net, count) values (h, '*', 1)
    on conflict (hour, net) do update set count = w2_admin_fails.count + 1
    returning count into everyone;
    return mine <= p_per_net and everyone <= p_total;
end $$;

create or replace function public.w2_admin_refund(p_net text, p_hour timestamptz)
returns void
language sql security definer set search_path = public as $$
    update w2_admin_fails set count = greatest(count - 1, 0)
    where hour = date_trunc('hour', p_hour at time zone 'utc') at time zone 'utc' and net in (coalesce(p_net, 'unknown'), '*');
$$;

-- ------------------------------------------------------------
-- Only the edge function may call any of these.
-- ------------------------------------------------------------

revoke execute on function
    public.w2_running(timestamptz), public.w2_ranked(uuid),
    public.w2_start_v2(text, text, integer, integer, timestamptz),
    public.w2_save_v2(uuid, uuid, text, integer, integer, boolean, boolean, jsonb, text, timestamptz),
    public.w2_close(uuid, uuid), public.w2_claim_v2(text, text, jsonb, text, timestamptz),
    public.w2_contest_view(text, integer, timestamptz), public.w2_admin_contests(timestamptz),
    public.w2_admin_contest_put(uuid, text, timestamptz, timestamptz, integer, timestamptz),
    public.w2_admin_contest_end(uuid, timestamptz), public.w2_admin_contest_cancel(uuid, timestamptz),
    public.w2_admin_entries(text, uuid, integer, integer, timestamptz),
    public.w2_admin_decide(uuid, uuid, text, integer, timestamptz),
    public.w2_admin_disqualify(uuid, uuid, boolean, timestamptz), public.w2_admin_run(uuid, uuid),
    public.w2_admin_attempt(text, timestamptz, integer, integer), public.w2_admin_refund(text, timestamptz)
from public, anon, authenticated;

grant execute on function
    public.w2_running(timestamptz), public.w2_ranked(uuid),
    public.w2_start_v2(text, text, integer, integer, timestamptz),
    public.w2_save_v2(uuid, uuid, text, integer, integer, boolean, boolean, jsonb, text, timestamptz),
    public.w2_close(uuid, uuid), public.w2_claim_v2(text, text, jsonb, text, timestamptz),
    public.w2_contest_view(text, integer, timestamptz), public.w2_admin_contests(timestamptz),
    public.w2_admin_contest_put(uuid, text, timestamptz, timestamptz, integer, timestamptz),
    public.w2_admin_contest_end(uuid, timestamptz), public.w2_admin_contest_cancel(uuid, timestamptz),
    public.w2_admin_entries(text, uuid, integer, integer, timestamptz),
    public.w2_admin_decide(uuid, uuid, text, integer, timestamptz),
    public.w2_admin_disqualify(uuid, uuid, boolean, timestamptz), public.w2_admin_run(uuid, uuid),
    public.w2_admin_attempt(text, timestamptz, integer, integer), public.w2_admin_refund(text, timestamptz)
to service_role;
