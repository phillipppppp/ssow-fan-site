-- ============================================================
-- Whale World: the gate for OG whale holders, and usernames.
--
-- Only new tables, all of them start with ww_, and none is linked to
-- a table of another game. Nothing old is changed or removed.
--
--   ww_asks       the numbers that work once, for 5 minutes
--   ww_visits     who is signed in, on which device, for 7 days
--   ww_seats      one place per whale: who walks with it now
--   ww_staked     staked whales and their owners (public knowledge,
--                 read again when it is older than an hour)
--   ww_counts     how often something was asked, for the limits
--   ww_state      the emergency switch, and when things ran last
--   ww_players    a wallet and its username
--   ww_old_names  names that rest: 30 days after a change, or for
--                 good when the admin took them away
--   ww_reserved   the names that are kept for the team
--
-- Every function takes the time (p_now) from the edge function, so
-- all rules and all tests run on one clock: the server's. Nothing
-- here can be read, written or called from a browser: RLS is on,
-- every grant is revoked, only the service role gets in.
-- ============================================================

create table if not exists public.ww_asks (
    nonce   text primary key check (nonce ~ '^[0-9A-Za-z]{24}$'),
    wallet  text not null check (wallet ~ '^0x[0-9a-f]{40}$'),
    origin  text not null,
    at      timestamptz not null
);
create index if not exists ww_asks_at on public.ww_asks (at);

create table if not exists public.ww_visits (
    id         uuid primary key default gen_random_uuid(),
    key_hash   text not null unique check (key_hash ~ '^[0-9a-f]{64}$'),      -- the device keeps the key, we only keep its fingerprint
    wallet     text not null check (wallet ~ '^0x[0-9a-f]{40}$'),
    at         timestamptz not null,
    until      timestamptz not null,
    whales     jsonb,                                                         -- the list from a moment ago
    whales_at  timestamptz
);
create index if not exists ww_visits_wallet on public.ww_visits (wallet, at desc);
create index if not exists ww_visits_until on public.ww_visits (until);

create table if not exists public.ww_seats (
    whale        integer primary key check (whale between 0 and 9999),
    visit        uuid not null references public.ww_visits (id) on delete cascade,
    ticket_hash  text not null check (ticket_hash ~ '^[0-9a-f]{64}$'),
    wallet       text not null,                    -- who walks
    owner        text not null,                    -- whose whale it is: the same wallet, or a cold one
    at           timestamptz not null,
    beat_at      timestamptz not null,             -- the last sign of life
    checked_at   timestamptz not null,             -- when Ethereum said last that this is right
    ended        text check (ended in ('sold', 'taken_back'))    -- somebody else owns the whale now, or the cold wallet took its permission back
);
create index if not exists ww_seats_visit on public.ww_seats (visit);

create table if not exists public.ww_staked (
    whale  integer primary key check (whale between 0 and 9999),
    owner  text not null,
    first  integer not null                        -- the whale it is written down under in the staking contract
);
create index if not exists ww_staked_owner on public.ww_staked (owner);

create table if not exists public.ww_counts (
    what  text not null,
    who   text not null,                           -- a fingerprint, or '*' for everybody
    slot  timestamptz not null,
    n     integer not null default 0,
    primary key (what, who, slot)
);
create index if not exists ww_counts_slot on public.ww_counts (slot);

create table if not exists public.ww_state (
    what  text primary key,
    at    timestamptz not null
);

create table if not exists public.ww_players (
    wallet       text primary key check (wallet ~ '^0x[0-9a-f]{40}$'),
    name         text check (char_length(name) between 2 and 16),             -- null: none, or taken away by the admin
    name_read    text unique,                      -- what makes two names the same: see keys() in names.ts
    name_look    text unique,
    first_at     timestamptz,                      -- when the very first name was picked
    first_whale  integer,
    changed_at   timestamptz,
    fixes        integer not null default 0,       -- typos corrected in the first hour
    hidden       boolean not null default false,   -- others see "Whale" instead
    badge        boolean not null default false,   -- the gold badge of the team
    last_whale   integer,
    seen_at      timestamptz
);
create index if not exists ww_players_whale on public.ww_players (last_whale, seen_at desc);
create index if not exists ww_players_changed on public.ww_players (changed_at desc);
create index if not exists ww_players_first on public.ww_players (first_whale, first_at desc);

create table if not exists public.ww_old_names (
    id         bigint generated always as identity primary key,
    name       text not null,
    name_read  text not null,
    name_look  text not null,
    wallet     text,                               -- who had it and may take it back; null: nobody
    until      timestamptz not null                -- 'infinity': taken away by the admin
);
create index if not exists ww_old_names_read on public.ww_old_names (name_read);
create index if not exists ww_old_names_look on public.ww_old_names (name_look);
create index if not exists ww_old_names_until on public.ww_old_names (until);

create table if not exists public.ww_reserved (
    name    text primary key check (char_length(name) between 2 and 16),
    inside  boolean not null default false,        -- also as a word in longer names
    at      timestamptz not null default now()
);

/* the list it begins with: START in names.ts. The owner changes it on the admin page. */
insert into public.ww_reserved (name, inside) values
    ('Admin', true), ('Administrator', true), ('Mod', true), ('Moderator', true), ('Official', true), ('Staff', true),
    ('SSoW', false), ('Secret Society', false), ('Whale World', false), ('Team', false), ('Support', false),
    ('Champ', false), ('Sir Champ', false), ('Doc', false), ('deeznutsron', false)
on conflict (name) do nothing;

alter table public.ww_asks      enable row level security;
alter table public.ww_visits    enable row level security;
alter table public.ww_seats     enable row level security;
alter table public.ww_staked    enable row level security;
alter table public.ww_counts    enable row level security;
alter table public.ww_state     enable row level security;
alter table public.ww_players   enable row level security;
alter table public.ww_old_names enable row level security;
alter table public.ww_reserved  enable row level security;
revoke all on public.ww_asks, public.ww_visits, public.ww_seats, public.ww_staked, public.ww_counts, public.ww_state,
    public.ww_players, public.ww_old_names, public.ww_reserved from public, anon, authenticated;
revoke all on sequence public.ww_old_names_id_seq from public, anon, authenticated;
grant select, insert, update, delete on public.ww_asks, public.ww_visits, public.ww_seats, public.ww_staked, public.ww_counts, public.ww_state,
    public.ww_players, public.ww_old_names, public.ww_reserved to service_role;

-- ------------------------------------------------------------
-- Limits, the emergency switch, and jobs that only one request
-- at a time should do.
-- ------------------------------------------------------------

/* Counts one more for each of these, [{ what, who, slot, most }], or for none of them and false when one is full: who is refused
   uses up nothing, neither their own tries nor those of others. Everybody together ('*') comes first in the list, then one
   wallet, then its network: always in this order, so that nobody waits for each other. */
create or replace function public.ww_count(p_all jsonb)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
    one record;
begin
    for one in select e.x ->> 'what' as what, e.x ->> 'who' as who, (e.x ->> 'slot')::timestamptz as slot, (e.x ->> 'most')::int as most
        from jsonb_array_elements(p_all) with ordinality as e(x, nr) order by e.nr loop
        insert into ww_counts as c (what, who, slot, n) values (one.what, one.who, one.slot, 1)
        on conflict (what, who, slot) do update set n = c.n + 1 where c.n < one.most;
        if not found then raise exception 'full'; end if;       -- takes back what was counted before it
    end loop;
    return true;
exception when raise_exception then
    return false;
end $$;

/* gives tries back: a right password, or a whale that is yours */
create or replace function public.ww_uncount(p_all jsonb)
returns void
language plpgsql security definer set search_path = public as $$
declare
    one jsonb;
begin
    for one in select e.x from jsonb_array_elements(p_all) with ordinality as e(x, nr) order by e.nr loop
        update ww_counts set n = greatest(0, n - 1) where what = one ->> 'what' and who = one ->> 'who' and slot = (one ->> 'slot')::timestamptz;
    end loop;
end $$;

/* true for the one request that may do this job now: when it ran last before p_before */
create or replace function public.ww_turn(p_what text, p_before timestamptz, p_now timestamptz)
returns boolean
language plpgsql security definer set search_path = public as $$
begin
    insert into ww_state as s (what, at) values (p_what, p_now)
    on conflict (what) do update set at = p_now where s.at <= p_before;
    return found;
end $$;

/* what ran when, and since when the gate is closed (null: it is open) */
create or replace function public.ww_when(p_what text)
returns timestamptz
language sql stable security definer set search_path = public as $$
    select at from ww_state where what = p_what;
$$;
create or replace function public.ww_mark(p_what text, p_at timestamptz)
returns void
language plpgsql security definer set search_path = public as $$
begin
    if p_at is null then delete from ww_state where what = p_what;
    else insert into ww_state (what, at) values (p_what, p_at) on conflict (what) do update set at = p_at;
    end if;
end $$;

/* throws away what is over */
create or replace function public.ww_sweep(p_now timestamptz)
returns void
language plpgsql security definer set search_path = public as $$
begin
    delete from ww_asks where at < p_now - interval '10 minutes';
    delete from ww_seats where beat_at < p_now - interval '1 day';
    delete from ww_visits v where until < p_now
        or (at < p_now - interval '3 hours' and (whales is null or whales = '[]') and not exists (select 1 from ww_seats s where s.visit = v.id));     -- without a whale only three hours
    delete from ww_counts where slot < p_now - interval '2 hours';
    delete from ww_old_names where until < p_now;
end $$;

-- ------------------------------------------------------------
-- Signing in
-- ------------------------------------------------------------

create or replace function public.ww_ask_put(p_nonce text, p_wallet text, p_origin text, p_now timestamptz)
returns void
language sql security definer set search_path = public as $$
    insert into ww_asks (nonce, wallet, origin, at) values (p_nonce, p_wallet, p_origin, p_now);
$$;

/* it works once: whoever asks for it takes it away */
create or replace function public.ww_ask_take(p_nonce text, p_now timestamptz)
returns jsonb
language sql security definer set search_path = public as $$
    with gone as (delete from ww_asks where nonce = p_nonce returning *)
    select jsonb_build_object('wallet', wallet, 'origin', origin, 'at', extract(epoch from at) * 1000)
    from gone where at > p_now - interval '5 minutes' and at <= p_now;
$$;

/* a new visit; one wallet has 10 at the most, the oldest go first */
create or replace function public.ww_visit_put(p_key_hash text, p_wallet text, p_now timestamptz, p_until timestamptz)
returns void
language plpgsql security definer set search_path = public as $$
begin
    perform pg_advisory_xact_lock(hashtext('ww_visits'), hashtext(p_wallet));       -- one after the other
    insert into ww_visits (key_hash, wallet, at, until) values (p_key_hash, p_wallet, p_now, p_until);
    delete from ww_visits where id in (select id from ww_visits where wallet = p_wallet order by at desc, id offset 10);
end $$;

create or replace function public.ww_visit(p_key_hash text, p_now timestamptz)
returns jsonb
language sql stable security definer set search_path = public as $$
    select jsonb_build_object('id', v.id, 'wallet', v.wallet, 'whales', v.whales, 'whales_at', extract(epoch from v.whales_at) * 1000)
    from ww_visits v where v.key_hash = p_key_hash and v.until > p_now;
$$;

create or replace function public.ww_visit_whales(p_visit uuid, p_whales jsonb, p_now timestamptz)
returns void
language sql security definer set search_path = public as $$
    update ww_visits set whales = p_whales, whales_at = p_now where id = p_visit;
$$;

/* "Sign out": the visit is gone, and with it its place */
create or replace function public.ww_visit_end(p_key_hash text)
returns void
language sql security definer set search_path = public as $$
    delete from ww_visits where key_hash = p_key_hash;
$$;

/* the same on all devices of this wallet */
create or replace function public.ww_visit_end_all(p_key_hash text)
returns void
language sql security definer set search_path = public as $$
    delete from ww_visits where wallet = (select wallet from ww_visits where key_hash = p_key_hash);
$$;

-- ------------------------------------------------------------
-- Staked whales
-- ------------------------------------------------------------

create or replace function public.ww_staked_put(p_rows jsonb, p_now timestamptz)
returns void
language plpgsql security definer set search_path = public as $$
begin
    perform pg_advisory_xact_lock(hashtext('ww_staked'));
    delete from ww_staked;
    insert into ww_staked (whale, owner, first)
        select distinct on ((r ->> 'whale')::int) (r ->> 'whale')::int, r ->> 'owner', (r ->> 'first')::int from jsonb_array_elements(p_rows) r;
    perform ww_mark('staked', p_now);
end $$;

/* the staked whales of these owners */
create or replace function public.ww_staked_of(p_owners jsonb)
returns jsonb
language sql stable security definer set search_path = public as $$
    select coalesce(jsonb_agg(jsonb_build_object('whale', s.whale, 'owner', s.owner) order by s.whale), '[]')
    from ww_staked s where s.owner in (select jsonb_array_elements_text(p_owners));
$$;

/* under which whale the staking contract has written these down */
create or replace function public.ww_staked_first(p_whales jsonb)
returns jsonb
language sql stable security definer set search_path = public as $$
    select coalesce(jsonb_agg(jsonb_build_object('whale', s.whale, 'first', s.first)), '[]')
    from ww_staked s where s.whale in (select jsonb_array_elements_text(p_whales)::int);
$$;

-- ------------------------------------------------------------
-- Places in town: one per whale. The newest ticket is the only one
-- that works. A place is free 12 minutes after its last sign of life.
-- ------------------------------------------------------------

/* no name, no place in town: null, or 'name_first', or 'name_again' when the owner took the name away */
create or replace function public.ww_unnamed(p_wallet text)
returns text
language sql stable security definer set search_path = public as $$
    select case when p.name is not null then null when p.first_at is not null then 'name_again' else 'name_first' end
    from (select 1) one left join ww_players p on p.wallet = p_wallet;
$$;

/* 'ok', or who is in the way: 'owner_here' or 'somebody_here', or what ww_unnamed says. p_checked: when Ethereum was asked and
   said that the whale is yours. p_mine: that is only known from the place itself, which must still be yours then. 'again': the
   place has changed hands since, so ask Ethereum again. */
create or replace function public.ww_sit(p_whale integer, p_visit uuid, p_wallet text, p_owner text, p_ticket_hash text,
    p_from integer, p_from_ticket text, p_checked timestamptz, p_mine boolean, p_now timestamptz)
returns text
language plpgsql security definer set search_path = public as $$
declare
    s ww_seats;
begin
    if ww_unnamed(p_wallet) is not null then return ww_unnamed(p_wallet); end if;
    perform pg_advisory_xact_lock(hashtext('ww_seat'), p_whale);
    perform 1 from ww_seats where whale in (p_whale, p_from) order by whale for update;     -- always in this order, as in ww_checked: nobody waits for each other
    select * into s from ww_seats where whale = p_whale;
    if p_mine and (s.whale is null or s.visit <> p_visit or s.ended is not null) then return 'again'; end if;
    if s.whale is not null and s.ended is null and s.owner <> p_owner and s.checked_at > p_checked then return 'again'; end if;      -- sold in the meantime
    if s.whale is not null and s.ended is null and s.beat_at > p_now - interval '12 minutes'
        and s.wallet <> p_wallet                         -- the same person on another device: the newest one is in
        and p_wallet <> p_owner                          -- the owner always gets in
        and s.owner = p_owner then                       -- another owner means it was sold: that place is over
        return case when s.wallet = s.owner then 'owner_here' else 'somebody_here' end;
    end if;
    insert into ww_seats (whale, visit, ticket_hash, wallet, owner, at, beat_at, checked_at)
        values (p_whale, p_visit, p_ticket_hash, p_wallet, p_owner, p_now, p_now, p_checked)
    on conflict (whale) do update set visit = excluded.visit, ticket_hash = excluded.ticket_hash, wallet = excluded.wallet, owner = excluded.owner,
        at = excluded.at, beat_at = excluded.beat_at, checked_at = excluded.checked_at, ended = null;
    /* going on with another whale: the old place is free at once */
    if p_from is not null and p_from <> p_whale then
        delete from ww_seats where whale = p_from and visit = p_visit and ticket_hash = p_from_ticket;
    end if;
    update ww_players set last_whale = p_whale, seen_at = p_now where wallet = p_wallet;
    return 'ok';
end $$;

/* a sign of life. 'ok', 'elsewhere' (a newer ticket of the same person has the place; if it is somebody else's: 'gone', because
   nobody may find out who is in town), 'sold', 'taken_back', 'gone' (no place any more: come in
   again), 'name_first' or 'name_again', or 'unsure' (Ethereum has not answered for an hour) */
create or replace function public.ww_beat(p_whale integer, p_visit uuid, p_ticket_hash text, p_now timestamptz)
returns text
language plpgsql security definer set search_path = public as $$
declare
    s ww_seats;
begin
    select * into s from ww_seats where whale = p_whale for update;
    if s.whale is null then return 'gone'; end if;
    if s.visit <> p_visit or s.ticket_hash <> p_ticket_hash then
        return case when s.wallet = (select v.wallet from ww_visits v where v.id = p_visit) then 'elsewhere' else 'gone' end;
    end if;
    if s.ended is not null then return s.ended; end if;
    if s.checked_at < p_now - interval '1 hour' then return 'unsure'; end if;
    if ww_unnamed(s.wallet) is not null then                -- the name was taken away: out, until there is a new one
        delete from ww_seats where whale = p_whale;
        return ww_unnamed(s.wallet);
    end if;
    update ww_seats set beat_at = p_now where whale = p_whale;
    update ww_players set seen_at = p_now where wallet = s.wallet;
    return 'ok';
end $$;

/* whose place it is, if this ticket is the one that works */
create or replace function public.ww_seat(p_whale integer, p_visit uuid)
returns jsonb
language sql stable security definer set search_path = public as $$
    select jsonb_build_object('owner', owner, 'checked_at', extract(epoch from checked_at) * 1000)
    from ww_seats where whale = p_whale and visit = p_visit and ended is null;
$$;

/* everybody in town, for the common check */
create or replace function public.ww_town(p_now timestamptz)
returns jsonb
language sql stable security definer set search_path = public as $$
    select coalesce(jsonb_agg(jsonb_build_object('whale', whale, 'wallet', wallet, 'owner', owner)), '[]')
    from ww_seats where ended is null and beat_at > p_now - interval '12 minutes';
$$;

/* and its result: [{ whale, wallet, owner, ended: null, 'sold' or 'taken_back' }]. p_asked: when Ethereum was asked. Only for places
   that are still held by the same people, and not checked again since. */
create or replace function public.ww_checked(p_rows jsonb, p_asked timestamptz)
returns void
language plpgsql security definer set search_path = public as $$
begin
    perform 1 from ww_seats s where s.whale in (select (r ->> 'whale')::int from jsonb_array_elements(p_rows) r) order by s.whale for update;
    update ww_seats s set checked_at = case when r ->> 'ended' is null then p_asked else s.checked_at end, ended = r ->> 'ended'
    from jsonb_array_elements(p_rows) r
    where s.whale = (r ->> 'whale')::int and s.wallet = r ->> 'wallet' and s.owner = r ->> 'owner' and s.ended is null and s.checked_at <= p_asked;
end $$;

-- ------------------------------------------------------------
-- Usernames
-- ------------------------------------------------------------

/* what the player (and later everybody else) sees. next: from when it can be changed (null: now);
   fix: until when typos can be corrected (null: that time is over) */
create or replace function public.ww_you(p_wallet text, p_now timestamptz)
returns jsonb
language sql stable security definer set search_path = public as $$
    select coalesce((
        select jsonb_build_object('name', p.name, 'hidden', p.hidden, 'badge', p.badge,
            'next', case when p.name is null or f.typo or p.changed_at + interval '7 days' <= p_now then null
                else extract(epoch from p.changed_at + interval '7 days') * 1000 end,
            'fix', case when p.name is not null and f.typo then extract(epoch from p.first_at + interval '1 hour') * 1000 end)
        from ww_players p, lateral (select coalesce(p.first_at > p_now - interval '1 hour' and p.fixes < 5, false) as typo) f
        where p.wallet = p_wallet), jsonb_build_object('name', null, 'hidden', false, 'badge', false, 'next', null, 'fix', null));
$$;

/* Is a name free for this wallet? { state: 'free' | 'taken' | 'close' | 'resting' | 'banned', other, until } */
create or replace function public.ww_name_free(p_wallet text, p_name text, p_read text, p_look text, p_now timestamptz)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
    p ww_players;
    o ww_old_names;
begin
    select * into p from ww_players where wallet <> p_wallet and (name_read = p_read or name_look = p_look)
        order by (lower(name) = lower(p_name)) desc limit 1;
    if p.wallet is not null then
        return jsonb_build_object('state', case when lower(p.name) = lower(p_name) then 'taken' else 'close' end, 'other', p.name);
    end if;
    select * into o from ww_old_names where until > p_now and (name_read = p_read or name_look = p_look) and wallet is distinct from p_wallet
        order by until desc limit 1;
    if o.id is not null then
        return jsonb_build_object('state', case when o.until = 'infinity' then 'banned' else 'resting' end, 'other', o.name,
            'until', case when o.until = 'infinity' then null else extract(epoch from o.until) * 1000 end);
    end if;
    return jsonb_build_object('state', 'free');
end $$;

/* which of these names are free: [{ name, read, look }] → the names, in the same order */
create or replace function public.ww_names_free(p_wallet text, p_names jsonb, p_now timestamptz)
returns jsonb
language sql stable security definer set search_path = public as $$
    select coalesce(jsonb_agg(n.one ->> 'name' order by n.nr), '[]')
    from jsonb_array_elements(p_names) with ordinality n(one, nr)
    where ww_name_free(p_wallet, n.one ->> 'name', n.one ->> 'read', n.one ->> 'look', p_now) ->> 'state' = 'free';
$$;

/* the old name rests for 30 days; only the same wallet may take it back */
create or replace function public.ww_name_rest(p_wallet text, p_until timestamptz, p_nobody boolean)
returns void
language sql security definer set search_path = public as $$
    insert into ww_old_names (name, name_read, name_look, wallet, until)
        select name, name_read, name_look, case when p_nobody then null else wallet end, p_until from ww_players where wallet = p_wallet and name is not null;
$$;

/* A player picks or changes the name. { state: 'ok' | 'same' | 'early' | 'taken' | 'close' | 'resting' | 'banned' | 'many', ... } */
create or replace function public.ww_name_set(p_wallet text, p_whale integer, p_name text, p_read text, p_look text, p_now timestamptz)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
    p ww_players;
    typo boolean;
    free jsonb;
begin
    perform pg_advisory_xact_lock(hashtext('ww_names'));                      -- one name at a time: nobody is faster than the checks
    select * into p from ww_players where wallet = p_wallet;
    typo := coalesce(p.first_at > p_now - interval '1 hour' and p.fixes < 5, false);
    if p.name = p_name then return jsonb_build_object('state', 'same'); end if;
    if p.name is not null and not typo and p.changed_at + interval '7 days' > p_now then
        return jsonb_build_object('state', 'early', 'next', extract(epoch from p.changed_at + interval '7 days') * 1000);
    end if;
    free := ww_name_free(p_wallet, p_name, p_read, p_look, p_now);
    if free ->> 'state' <> 'free' then return free; end if;
    /* a whale that wanders from wallet to wallet can't collect names */
    if p.first_at is null and (select count(*) from ww_players where first_whale = p_whale and first_at > p_now - interval '30 days') >= 5 then
        return jsonb_build_object('state', 'many');
    end if;
    if not typo then perform ww_name_rest(p_wallet, p_now + interval '30 days', false); end if;       -- a name with a typo keeps nothing from others
    delete from ww_old_names where wallet = p_wallet and (name_read = p_read or name_look = p_look);
    insert into ww_players as x (wallet, name, name_read, name_look, first_at, first_whale, changed_at, last_whale, seen_at)
        values (p_wallet, p_name, p_read, p_look, p_now, p_whale, p_now, p_whale, p_now)
    on conflict (wallet) do update set name = p_name, name_read = p_read, name_look = p_look, changed_at = p_now,
        first_at = coalesce(x.first_at, p_now), first_whale = coalesce(x.first_whale, p_whale),
        fixes = x.fixes + case when typo and x.name is not null then 1 else 0 end;
    return jsonb_build_object('state', 'ok');
end $$;

-- ------------------------------------------------------------
-- The admin page
-- ------------------------------------------------------------

create or replace function public.ww_reserved_list()
returns jsonb
language sql stable security definer set search_path = public as $$
    select coalesce(jsonb_agg(jsonb_build_object('name', name, 'inside', inside) order by lower(name)), '[]') from ww_reserved;
$$;

create or replace function public.ww_admin_row(p public.ww_players, p_now timestamptz)
returns jsonb
language sql stable security definer set search_path = public as $$
    select jsonb_build_object('wallet', p.wallet, 'name', p.name, 'hidden', p.hidden, 'badge', p.badge, 'whale', p.last_whale,
        'changed', extract(epoch from p.changed_at) * 1000, 'seen', extract(epoch from p.seen_at) * 1000,
        'here', exists (select 1 from ww_seats s where s.wallet = p.wallet and s.ended is null and s.beat_at > p_now - interval '12 minutes'));
$$;

/* players by the whale they walked with last, by wallet, by a part of the name or of what it looks like, or all of them: the newest names first */
create or replace function public.ww_admin_players(p_whale integer, p_wallets jsonb, p_text text, p_read text, p_look text, p_offset integer, p_now timestamptz)
returns jsonb
language sql stable security definer set search_path = public as $$
    with fits as (
        select p.* from ww_players p
        where (p_whale is null and p_wallets is null and p_text is null and p.name is not null)
            or p.last_whale = p_whale
            or p.wallet in (select jsonb_array_elements_text(p_wallets))
            or (p_text is not null and strpos(lower(p.name), lower(p_text)) > 0)
            or strpos(p.name_read, p_read) > 0 or strpos(p.name_look, p_look) > 0
    )
    select jsonb_build_object('total', (select count(*) from fits), 'rows', coalesce((
        select jsonb_agg(ww_admin_row(f, p_now) order by f.changed_at desc nulls last, f.wallet)
        from (select * from fits order by changed_at desc nulls last, wallet limit 50 offset p_offset) f), '[]'));
$$;

/* everybody who walks with this whale right now, also without a name */
create or replace function public.ww_admin_seat(p_whale integer, p_now timestamptz)
returns text
language sql stable security definer set search_path = public as $$
    select wallet from ww_seats where whale = p_whale and ended is null and beat_at > p_now - interval '12 minutes';
$$;

create or replace function public.ww_admin_hide(p_wallet text, p_hidden boolean)
returns boolean
language plpgsql security definer set search_path = public as $$
begin
    update ww_players set hidden = p_hidden where wallet = p_wallet;
    return found;
end $$;

/* The name is taken away for good: nobody can use it again, and the player picks a new one. 'ok', 'nobody', or 'changed' when
   the player has another name by now. */
create or replace function public.ww_admin_reset(p_wallet text, p_name text)
returns text
language plpgsql security definer set search_path = public as $$
declare
    now_ text;
begin
    perform pg_advisory_xact_lock(hashtext('ww_names'));
    select name into now_ from ww_players where wallet = p_wallet;
    if now_ is null then return 'nobody'; end if;
    if now_ <> p_name then return 'changed'; end if;
    perform ww_name_rest(p_wallet, 'infinity', true);
    update ww_players set name = null, name_read = null, name_look = null, hidden = false where wallet = p_wallet;
    return 'ok';
end $$;

/* The owner gives a name, also a reserved one. The player's 7 days begin now. The same states as ww_name_set. */
create or replace function public.ww_admin_give(p_wallet text, p_whale integer, p_name text, p_read text, p_look text, p_badge boolean, p_now timestamptz)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
    p ww_players;
    free jsonb;
begin
    perform pg_advisory_xact_lock(hashtext('ww_names'));
    select * into p from ww_players where wallet = p_wallet;
    if p.name is distinct from p_name then
        free := ww_name_free(p_wallet, p_name, p_read, p_look, p_now);
        if free ->> 'state' in ('taken', 'close') then return free; end if;   -- somebody has it; a resting name may be given
        perform ww_name_rest(p_wallet, p_now + interval '30 days', false);
        delete from ww_old_names where name_read = p_read or name_look = p_look;
    end if;
    /* fixes = 5: a given name has no typos, so the hour for them is over */
    insert into ww_players as x (wallet, name, name_read, name_look, first_at, first_whale, changed_at, fixes, badge, last_whale)
        values (p_wallet, p_name, p_read, p_look, p_now, p_whale, p_now, 5, p_badge, p_whale)
    on conflict (wallet) do update set name = p_name, name_read = p_read, name_look = p_look, badge = p_badge, hidden = false,
        changed_at = case when x.name is distinct from p_name then p_now else x.changed_at end,
        fixes = case when x.name is distinct from p_name then 5 else x.fixes end,
        first_at = coalesce(x.first_at, p_now), last_whale = coalesce(x.last_whale, p_whale);
    return jsonb_build_object('state', 'ok');
end $$;

create or replace function public.ww_admin_badge(p_wallet text, p_badge boolean)
returns boolean
language plpgsql security definer set search_path = public as $$
begin
    update ww_players set badge = p_badge where wallet = p_wallet;
    return found;
end $$;

create or replace function public.ww_admin_reserve(p_name text, p_inside boolean, p_now timestamptz)
returns void
language sql security definer set search_path = public as $$
    insert into ww_reserved (name, inside, at) values (p_name, p_inside, p_now) on conflict (name) do update set inside = p_inside;
$$;
create or replace function public.ww_admin_unreserve(p_name text)
returns void
language sql security definer set search_path = public as $$
    delete from ww_reserved where name = p_name;
$$;

/* the names that were taken away, the newest first, and one of them back */
create or replace function public.ww_admin_banned()
returns jsonb
language sql stable security definer set search_path = public as $$
    select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'name', b.name) order by b.id desc), '[]')
    from (select * from ww_old_names where until = 'infinity' order by id desc limit 200) b;
$$;
create or replace function public.ww_admin_unban(p_id bigint)
returns void
language sql security definer set search_path = public as $$
    delete from ww_old_names where id = p_id and until = 'infinity';
$$;

/* all names, to see who already has one that is put on the list */
create or replace function public.ww_admin_names()
returns jsonb
language sql stable security definer set search_path = public as $$
    select coalesce(jsonb_agg(jsonb_build_object('name', name, 'whale', last_whale, 'badge', badge)), '[]') from ww_players where name is not null;
$$;

create or replace function public.ww_admin_town(p_now timestamptz)
returns jsonb
language sql stable security definer set search_path = public as $$
    select jsonb_build_object('closed', extract(epoch from (select at from ww_state where what = 'closed')) * 1000,
        'here', (select count(*) from ww_seats where ended is null and beat_at > p_now - interval '12 minutes'),
        'names', (select count(*) from ww_players where name is not null),
        'checked', extract(epoch from (select at from ww_state where what = 'checked')) * 1000,
        'staked', extract(epoch from (select at from ww_state where what = 'staked')) * 1000);
$$;

-- only the edge function may call any of these
do $$
declare
    f record;
begin
    for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
        where n.nspname = 'public' and p.proname like 'ww\_%'
    loop
        execute format('revoke all on function %s from public, anon, authenticated', f.sig);
        execute format('grant execute on function %s to service_role', f.sig);
    end loop;
end $$;
