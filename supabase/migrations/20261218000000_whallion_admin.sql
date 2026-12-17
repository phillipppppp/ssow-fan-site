-- ============================================================
-- Whallion, milestone D: the admin page's database.
-- Only adds: two tables, two columns, a trigger, new functions, and
-- new versions of five functions that do everything they did before:
--   wh_save_dive, wh_save_run, wh_save_round
--               also record who gave a logged answer (wh_tries), in
--               the same step that logs it
--   wh_new_day  also warns when it has to reuse an Ocean prompt (it
--               already warned for General)
--   wh_cleanup  also clears old tries and old sign-in counts
-- wh_accept and wh_reject stay as they are. The admin page approves
-- through wh_approve, which re-scores today's Daily dives that tried
-- the answer (never lowering one).
-- wh_duel_recent gives the home screen's Recent 1v1s (it replaced the
-- Discord post; the posted columns from milestone C now mean "listed").
-- ============================================================

-- when a logged answer was decided, and the answer it was approved as
alter table public.wh_unlisted add column if not exists decided_at timestamptz;
alter table public.wh_unlisted add column if not exists answer_id bigint references public.wh_answers (id) on delete set null;

-- who gave each logged answer: one row per logged answer per dive, run or round
create table if not exists public.wh_tries (
    id          bigint generated always as identity primary key,
    unlisted_id bigint not null references public.wh_unlisted (id) on delete cascade,
    player_id   uuid not null references public.wh_players (id) on delete cascade,
    mode        text not null check (mode in ('daily', 'unlimited', 'duel')),
    source_id   uuid not null,                         -- the Daily dive, the run or the 1v1 round
    step        smallint not null,                     -- which of its prompts
    said        text not null,                         -- what they typed (at most 80 characters)
    at          timestamptz not null default now(),
    unique (unlisted_id, source_id, step)
);
create index if not exists wh_tries_source on public.wh_tries (source_id);
create index if not exists wh_tries_player on public.wh_tries (unlisted_id, player_id);

-- admin sign-in tries per hour: per network (salted hash, or 'unknown') and in total ('*')
create table if not exists public.wh_admin_fails (
    hour        timestamptz not null,
    net         text not null,
    count       integer not null default 0,
    primary key (hour, net)
);

alter table public.wh_tries       enable row level security;
alter table public.wh_admin_fails enable row level security;
revoke all on public.wh_tries, public.wh_admin_fails from public, anon, authenticated;
grant select, insert, update, delete on public.wh_tries, public.wh_admin_fails to service_role;

-- a decision keeps its time; back to 'new' (an undone reject) clears it
create or replace function public.wh_unlisted_decided()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
    if new.status is distinct from old.status then
        new.decided_at := case when new.status = 'new' then null else clock_timestamp() end;
    end if;
    return new;
end $$;

drop trigger if exists wh_unlisted_decided on public.wh_unlisted;
create trigger wh_unlisted_decided before update of status on public.wh_unlisted
    for each row execute function public.wh_unlisted_decided();

-- log an unlisted answer (as the save functions always did) and who gave it
create or replace function public.wh_log_try(
    p_prompt text, p_key text, p_example text, p_now timestamptz,
    p_player uuid, p_mode text, p_source uuid, p_step smallint
)
returns void
language plpgsql security definer set search_path = public as $$
declare uid bigint;
begin
    insert into wh_unlisted (prompt_id, key, example, first_seen, last_seen)
    values (p_prompt, p_key, left(p_example, 80), p_now, p_now)
    on conflict (prompt_id, key) do update set count = wh_unlisted.count + 1, last_seen = excluded.last_seen
    returning id into uid;
    insert into wh_tries (unlisted_id, player_id, mode, source_id, step, said, at)
    values (uid, p_player, p_mode, p_source, p_step, left(coalesce(p_example, ''), 80), p_now)
    on conflict (unlisted_id, source_id, step) do nothing;
end $$;

-- save a dive if nobody saved it since it was read (version), and in
-- the same step count the answer or log an unlisted one (and who gave it)
create or replace function public.wh_save_dive(
    p_id uuid, p_version integer, p_step smallint, p_issued_at timestamptz, p_tried text,
    p_answers jsonb, p_depth integer, p_rarest real, p_total_ms integer, p_finished boolean,
    p_flag text, p_now timestamptz, p_count bigint, p_log_prompt text, p_log_key text, p_log_example text
)
returns integer
language plpgsql security definer set search_path = public as $$
declare v integer; pl uuid;
begin
    update wh_dives set
        step = p_step, issued_at = p_issued_at, tried = p_tried, answers = p_answers, depth = p_depth,
        rarest = p_rarest, total_ms = p_total_ms, touched_at = p_now,
        finished_at = case when p_finished and finished_at is null then p_now else finished_at end,
        flagged = coalesce(flagged, p_flag), version = version + 1
    where id = p_id and version = p_version
    returning version, player_id into v, pl;
    if v is null then return null; end if;
    if p_count is not null then
        update wh_answers set n = n + 1 where id = p_count;
    end if;
    if p_log_key is not null and p_log_key <> '' then
        perform wh_log_try(p_log_prompt, p_log_key, p_log_example, p_now, pl, 'daily', p_id, p_step);
    end if;
    return v;
end $$;

-- save a run if nobody saved it since it was read; a right answer adds to the
-- player's Unlimited count, an unlisted one is logged for review (and who gave it).
-- Rarity counts (wh_answers.n) never change here.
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
        perform wh_log_try(p_log_prompt, p_log_key, p_log_example, p_now, pl, 'unlimited', p_id, p_step);
    end if;
    return v;
end $$;

-- Save a round if nobody saved it since it was read; an unlisted answer is logged for
-- review (and who gave it). Rarity counts, the Daily, Unlimited and the Unlimited count
-- never change here. The 1v1's row is locked first, so a save and the call that ends
-- the 1v1 never overlap: once the 1v1 has ended, its rounds can't change (-1).
create or replace function public.wh_save_round(
    p_id uuid, p_version integer, p_step smallint, p_issued_at timestamptz, p_tried text,
    p_answers jsonb, p_depth integer, p_rarest real, p_total_ms integer, p_finished boolean,
    p_flag text, p_now timestamptz, p_log_prompt text, p_log_key text, p_log_example text
)
returns integer
language plpgsql security definer set search_path = public as $$
declare v integer; d uuid; pl uuid;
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
    returning version, player_id into v, pl;
    if v is null then return null; end if;
    if p_log_key is not null and p_log_key <> '' then
        perform wh_log_try(p_log_prompt, p_log_key, p_log_example, p_now, pl, 'duel', p_id, p_step);
    end if;
    return v;
end $$;

-- Approve a logged answer from the admin page: it joins the prompt from review (and
-- the day's fixed table when the prompt is in that Daily). The lists are JSON, like
-- the other lists the function sends: p_keys are the answer's own matcher keys; p_match
-- are the logged keys the matcher now takes as this answer (its typos). Every Daily dive
-- of p_day that tried one of them on this prompt is re-scored,
-- once, and never lowered: a prompt that ran out of time, or scored less, now scores
-- the approved answer; one that scored as much or more keeps its score. A prompt an
-- earlier approval already re-scored changes again only if this word was typed before
-- that one (it would have closed the prompt), and keeps what it scored in play. A finished,
-- unflagged dive moves its rarity count to the approved answer. Returns how many dives
-- changed.
create or replace function public.wh_approve(
    p_prompt text, p_name text, p_aliases jsonb, p_keys jsonb, p_tier smallint,
    p_hidden boolean, p_match jsonb, p_day date
)
returns integer
language plpgsql security definer set search_path = public as $$
declare
    aid bigint;
    v_share numeric;
    v_pts integer;
    v_keys text[];
    v_aliases text[] := array(select jsonb_array_elements_text(case when jsonb_typeof(p_aliases) = 'array' then p_aliases else '[]' end));
    v_own text[] := array(select jsonb_array_elements_text(case when jsonb_typeof(p_keys) = 'array' then p_keys else '[]' end));
    v_match text[] := array(select jsonb_array_elements_text(case when jsonb_typeof(p_match) = 'array' then p_match else '[]' end));
    done integer := 0;
    did uuid;
    r record;
    i integer;
    e jsonb;
    old_pts integer;
    old_aid bigint;
    old_was integer;
    v_at timestamptz;
    v_tid bigint;
    w_at timestamptz;
    w_tid bigint;
    v_said text;
    v_key text;
    na jsonb;
begin
    if p_tier is null or p_tier < 1 or p_tier > 6 then
        raise exception 'whallion: the tier must be 1 (Minnow) to 6 (Whallion)';
    end if;
    if p_name is null or btrim(p_name) = '' then raise exception 'whallion: an answer needs a name'; end if;
    if coalesce(array_length(v_own, 1), 0) = 0 or '' = any (v_own) then
        raise exception 'whallion: an answer needs at least one key';
    end if;
    -- one approval of a prompt at a time
    perform 1 from wh_prompts where id = p_prompt for update;
    if not found then raise exception 'whallion: no such prompt %', p_prompt; end if;
    -- the bank files own their answers: change those there, never here
    if exists (select 1 from wh_answers where prompt_id = p_prompt and name = p_name and source = 'bank') then
        raise exception 'whallion: "%" is a bank answer of %; change it in the bank files', p_name, p_prompt;
    end if;
    if exists (select 1 from wh_answers where prompt_id = p_prompt and name = p_name and not retired) then
        raise exception 'whallion: "%" is already an answer of %', p_name, p_prompt;
    end if;
    if exists (select 1 from wh_answers where prompt_id = p_prompt and name <> p_name and not retired and keys && v_own) then
        raise exception 'whallion: one of those keys already belongs to another answer of %', p_prompt;
    end if;

    v_share := wh_start_share(p_tier);
    v_pts := wh_points(p_tier);
    insert into wh_answers (prompt_id, name, aliases, keys, tier, hidden, source)
    values (p_prompt, p_name, v_aliases, v_own, p_tier, coalesce(p_hidden, false), 'review')
    on conflict (prompt_id, name) do update set
        aliases = excluded.aliases, keys = excluded.keys, tier = excluded.tier, hidden = excluded.hidden, retired = false
    returning id into aid;
    v_keys := array(select distinct k from unnest(v_own || v_match) k where k <> '');
    update wh_unlisted set status = 'accepted', answer_id = aid
    where prompt_id = p_prompt and key = any (v_keys) and status = 'new';

    if not exists (select 1 from wh_days where day = p_day and p_prompt = any (prompts)) then
        return 0;
    end if;
    update wh_days set tiers = jsonb_set(tiers, array[p_prompt, aid::text], jsonb_build_object('t', p_tier, 's', v_share), true)
    where day = p_day and tiers ? p_prompt;

    for did in
        select distinct t.source_id
        from wh_tries t
        join wh_unlisted u on u.id = t.unlisted_id
        join wh_dives d on d.id = t.source_id
        where t.mode = 'daily' and u.prompt_id = p_prompt and u.key = any (v_keys)
          and d.day = p_day and d.mode = 'daily' and t.step = array_position(d.prompts, p_prompt) - 1
    loop
        select id, answers, prompts, finished_at, flagged into r from wh_dives where id = did for update;
        i := array_position(r.prompts, p_prompt) - 1;
        e := r.answers -> i;
        continue when e is null;                       -- still being played: they can type it again
        old_pts := coalesce((e ->> 'points')::int, 0);
        continue when e ->> 'kind' = 'answer' and old_pts >= v_pts;   -- never lower a dive
        old_aid := case when e ->> 'kind' = 'answer' then (e ->> 'answer_id')::bigint end;
        select t.said, u.key, t.at, t.id into v_said, v_key, v_at, v_tid
        from wh_tries t join wh_unlisted u on u.id = t.unlisted_id
        where t.source_id = did and t.step = i and u.prompt_id = p_prompt and u.key = any (v_keys)
        order by t.at, t.id limit 1;
        -- already re-scored by an earlier approval: the word typed first would have closed the
        -- prompt, so a word typed after that one changes nothing; "was" stays what it scored in play
        old_was := old_pts;
        if (e ->> 'approved')::boolean is true then
            select t.at, t.id into w_at, w_tid
            from wh_tries t join wh_unlisted u on u.id = t.unlisted_id
            where t.source_id = did and t.step = i and u.prompt_id = p_prompt and u.key = e ->> 'key'
            order by t.at, t.id limit 1;
            continue when not found or (w_at, w_tid) < (v_at, v_tid);
            old_was := coalesce((e ->> 'was')::int, old_pts);
        end if;
        e := e || jsonb_build_object('said', v_said, 'key', v_key, 'kind', 'answer', 'answer_id', aid, 'name', p_name,
                                     'tier', p_tier, 'points', v_pts, 'share', v_share, 'approved', true, 'was', old_was);
        na := jsonb_set(r.answers, array[i::text], e);
        update wh_dives set
            answers = na,
            depth = depth + v_pts - old_pts,
            rarest = (select min((x ->> 'share')::real) from jsonb_array_elements(na) x where x ->> 'kind' = 'answer'),
            version = version + 1
        where id = did;
        -- the finish already counted this dive's answers (wh_count_finished): move its count
        if r.finished_at is not null and r.flagged is null then
            update wh_answers set n = n + 1 where id = aid;
            if old_aid is not null then update wh_answers set n = greatest(n - 1, 0) where id = old_aid; end if;
        end if;
        done := done + 1;
    end loop;
    return done;
end $$;

-- undo a reject: its "not" word from review goes, and it's back on the review list
create or replace function public.wh_unreject(p_prompt text, p_key text)
returns boolean
language plpgsql security definer set search_path = public as $$
declare ex text;
begin
    select example into ex from wh_unlisted where prompt_id = p_prompt and key = p_key and status = 'rejected' for update;
    if not found then return false; end if;
    delete from wh_marks where prompt_id = p_prompt and kind = 'not' and word = ex and source = 'review';
    update wh_unlisted set status = 'new', answer_id = null where prompt_id = p_prompt and key = p_key;
    return true;
end $$;

-- the review list: 'new' (most players first) or 'done' (latest decisions first), with a
-- search on the prompt, its text, the word or its key (plain text, no wildcards)
create or replace function public.wh_admin_list(p_status text, p_search text, p_day date, p_limit integer, p_offset integer)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
    s text := nullif(lower(btrim(coalesce(p_search, ''))), '');
    today text[];
    tot integer;
    res jsonb;
begin
    if p_status is null or p_status not in ('new', 'done') then raise exception 'whallion: unknown status %', p_status; end if;
    select prompts into today from wh_days where day = p_day;
    select count(*)::int into tot
    from wh_unlisted u join wh_prompts p on p.id = u.prompt_id
    where (u.status = 'new') = (p_status = 'new')
      and (s is null or strpos(lower(p.text), s) > 0 or strpos(lower(u.example), s) > 0 or strpos(u.key, s) > 0 or strpos(lower(u.prompt_id), s) > 0);
    select coalesce(jsonb_agg(x.o order by x.rn), '[]') into res from (
        select jsonb_build_object(
                   'id', u.id, 'prompt', u.prompt_id, 'text', p.text, 'pack', p.pack, 'letter', p.letter, 'names', coalesce(p.names, false),
                   'retired', p.retired, 'today', coalesce(u.prompt_id = any (today), false),
                   'key', u.key, 'example', u.example, 'count', u.count, 'players', c.players,
                   'first_seen', u.first_seen, 'last_seen', u.last_seen, 'status', u.status, 'decided_at', u.decided_at,
                   'answer', (select jsonb_build_object('name', a.name, 'tier', a.tier) from wh_answers a
                              where a.id = u.answer_id
                                 or (u.answer_id is null and u.status = 'accepted' and a.prompt_id = u.prompt_id and u.key = any (a.keys))
                              order by (a.id = u.answer_id) desc limit 1)
               ) as o,
               row_number() over (order by
                   case when p_status = 'new' then c.players end desc nulls last,
                   case when p_status = 'new' then u.count end desc nulls last,
                   case when p_status = 'new' then u.last_seen end desc nulls last,
                   case when p_status = 'done' then u.decided_at end desc nulls last,
                   u.id desc) as rn
        from wh_unlisted u
        join wh_prompts p on p.id = u.prompt_id
        cross join lateral (select count(distinct t.player_id)::int as players from wh_tries t where t.unlisted_id = u.id) c
        where (u.status = 'new') = (p_status = 'new')
          and (s is null or strpos(lower(p.text), s) > 0 or strpos(lower(u.example), s) > 0 or strpos(u.key, s) > 0 or strpos(lower(u.prompt_id), s) > 0)
        order by rn
        limit greatest(coalesce(p_limit, 50), 0) offset greatest(coalesce(p_offset, 0), 0)
    ) x;
    return jsonb_build_object('rows', res, 'total', tot);
end $$;

-- names: the day's board with hidden players and flags (no search), or any name containing the search
create or replace function public.wh_admin_players(p_day date, p_search text, p_limit integer)
returns jsonb
language sql stable security definer set search_path = public as $$
    select coalesce(jsonb_agg(x.o order by x.rn), '[]') from (
        select jsonb_build_object('player', p.id, 'name', p.name::text, 'hidden', p.hidden, 'depth', d.depth, 'flagged', d.flagged) as o,
               row_number() over (order by d.depth desc nulls last, d.rarest asc nulls last, d.total_ms asc, d.finished_at asc, p.name) as rn
        from wh_players p
        left join wh_dives d on d.player_id = p.id and d.day = p_day and d.mode = 'daily' and d.finished_at is not null
        where p.name is not null
          and case when nullif(btrim(coalesce(p_search, '')), '') is null then d.id is not null
                   else strpos(lower(p.name::text), lower(btrim(p_search))) > 0 end
        order by rn
        limit greatest(coalesce(p_limit, 50), 0)
    ) x;
$$;

-- hide or show a name on the board; null when there's no such player
create or replace function public.wh_hide(p_player uuid, p_hidden boolean)
returns jsonb
language sql security definer set search_path = public as $$
    update wh_players set hidden = p_hidden where id = p_player
    returning jsonb_build_object('player', id, 'name', name::text, 'hidden', hidden);
$$;

-- one admin sign-in try: counted before the password is checked, so tries at the same
-- moment can't slip past; true while this network and everyone together are under the limits
create or replace function public.wh_admin_attempt(p_net text, p_hour timestamptz, p_per_net integer, p_total integer)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
    h timestamptz := date_trunc('hour', p_hour at time zone 'utc') at time zone 'utc';
    mine integer;
    everyone integer;
begin
    insert into wh_admin_fails (hour, net, count) values (h, coalesce(p_net, 'unknown'), 1)
    on conflict (hour, net) do update set count = wh_admin_fails.count + 1
    returning count into mine;
    insert into wh_admin_fails (hour, net, count) values (h, '*', 1)
    on conflict (hour, net) do update set count = wh_admin_fails.count + 1
    returning count into everyone;
    return mine <= p_per_net and everyone <= p_total;
end $$;

-- a right password gives its try back
create or replace function public.wh_admin_refund(p_net text, p_hour timestamptz)
returns void
language sql security definer set search_path = public as $$
    update wh_admin_fails set count = greatest(count - 1, 0)
    where hour = date_trunc('hour', p_hour at time zone 'utc') at time zone 'utc' and net in (coalesce(p_net, 'unknown'), '*');
$$;

-- the unused Daily prompts, and about how many days they last (a day takes 1 Ocean
-- prompt and 6 General ones; letter prompts are left out of the days, to be safe)
create or replace function public.wh_pool_left()
returns jsonb
language sql stable security definer set search_path = public as $$
    select jsonb_build_object('general', c.g, 'ocean', c.o, 'days', least(c.om, floor(c.gm / 6.0)::int))
    from (select count(*) filter (where pack = 'general')::int as g,
                 count(*) filter (where pack = 'ocean')::int as o,
                 count(*) filter (where pack = 'general' and letter is null)::int as gm,
                 count(*) filter (where pack = 'ocean' and letter is null)::int as om
          from wh_prompts
          where use = 'daily' and not retired and last_daily is null and pack in ('general', 'ocean')) c;
$$;

-- The day picker, exactly as before (20261216000000), plus a warning when the Ocean
-- prompt has to be a reused one (or there is none).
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
    select p.id, p.kind, p.letter, p.last_daily into ocean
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
    -- no unused Ocean prompt left: say so, as for General below
    if ocean.id is null then
        raise warning 'whallion: no Ocean prompt for the Daily on %', p_day;
    elsif ocean.last_daily is not null then
        raise warning 'whallion: no unused Ocean prompt left (reusing % from % on %)', ocean.id, ocean.last_daily, p_day;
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

-- The daily cleanup, as before, plus: tries of an answer decided before yesterday, and
-- sign-in counts from before yesterday.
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
    delete from wh_tries t using wh_unlisted u
    where u.id = t.unlisted_id and u.status <> 'new' and coalesce(u.decided_at, t.at) < new.day - 1;
    delete from wh_admin_fails where hour < new.day - 1;
    return null;
end;
$$;

-- Recent 1v1s on the Whallion page: the last p_limit 1v1s played to the end that made the
-- list (wh_duel_post decided it once: a right answer from each player, no inhumanly fast
-- round, a few an hour), newest first. A 1v1 with a hidden or nameless player is left out,
-- as on the board. Only the names, the score (the winner's first) and when it ended.
create or replace function public.wh_duel_recent(p_limit integer)
returns jsonb
language sql stable security definer set search_path = public as $$
    select coalesce(jsonb_agg(jsonb_build_object('winner', x.winner, 'loser', x.loser, 'won', x.won, 'lost', x.lost, 'at', x.ended_at)
                              order by x.ended_at desc), '[]')
    from (
        select w.name::text as winner, l.name::text as loser,
               case when d.winner_id = d.host_id then d.host_wins else d.guest_wins end as won,
               case when d.winner_id = d.host_id then d.guest_wins else d.host_wins end as lost,
               d.ended_at
        from wh_duels d
        join wh_players w on w.id = d.winner_id
        join wh_players l on l.id = case when d.winner_id = d.host_id then d.guest_id else d.host_id end
        where d.posted and d.how = 'played' and d.ended_at is not null
          and w.name is not null and not w.hidden and l.name is not null and not l.hidden
        order by d.ended_at desc
        limit greatest(0, least(p_limit, 50))
    ) x;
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
