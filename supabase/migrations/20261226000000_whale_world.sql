-- ============================================================
-- Whale World: the gate for OG whale holders, and usernames.
--
-- Only new tables, all of them start with ww_, and none is linked to
-- a table of another game. Nothing old is changed or removed.
--
--   ww_players    everybody who has come in with the holder role: one
--                 Discord account is one player, with one username and
--                 one whale number
--   ww_wallets    wallets that players have proven to be theirs, and the
--                 whales in them. Only their owner ever gets to see one
--   ww_codes      codes that are on their way into a bio at OpenSea
--   ww_visits     who is logged in, on which device, for 7 days
--   ww_seats      who is in town, on which device: one place per player
--   ww_counts     how often something was asked, for the limits
--   ww_state      the owner's two switches, and when things ran last
--   ww_old_names  names that rest: 30 days after a change, or for
--                 good when the admin took them away
--   ww_reserved   the names that are kept for the team
--
-- Every function takes the time (p_now) from the edge function, so
-- all rules and all tests run on one clock: the server's. Nothing
-- here can be read, written or called from a browser: RLS is on,
-- every grant is revoked, only the service role gets in.
--
-- What belongs to one player is changed by one request at a time
-- (ww_lock), always in this order: the lock, the visit, the place.
-- ============================================================

create table if not exists public.ww_players (
    discord      text primary key check (discord ~ '^[0-9]{15,20}$'),
    handle       text not null check (char_length(handle) <= 40),             -- the username at Discord, as it was at the last login
    shown        text check (char_length(shown) <= 40),                       -- and the two other names people have there:
    nick         text check (char_length(nick) <= 40),                        --   for everybody, and in our server
    at           timestamptz not null,                                        -- the first login
    checked_at   timestamptz not null,                                        -- when Discord was asked last and said: has the role
    whale        integer check (whale between 0 and 9999),                    -- typed in, or picked from the checked wallets
    name         text check (char_length(name) between 2 and 16),             -- the username in town. null: none, or taken away by the admin
    name_read    text unique,                                                 -- what makes two names the same: see keys() in names.ts
    name_look    text unique,
    first_at     timestamptz,                                                 -- when the very first name was picked
    changed_at   timestamptz,
    fixes        integer not null default 0,                                  -- typos corrected in the first hour
    hidden       boolean not null default false,                              -- others see "Whale" instead
    badge        boolean not null default false,                              -- the gold badge of the team
    seen_at      timestamptz not null
);
create index if not exists ww_players_whale on public.ww_players (whale);
create index if not exists ww_players_changed on public.ww_players (changed_at desc);

/* one wallet belongs to one player: whoever proved it last. How that is done: proof.ts */
create table if not exists public.ww_wallets (
    wallet     text primary key check (wallet ~ '^0x[0-9a-f]{40}$'),
    player     text not null references public.ww_players (discord) on delete cascade,
    at         timestamptz not null,                                          -- when it was proven
    whales     integer[],                                                     -- the original whales in it, staked ones too. null: nobody could tell us yet
    looked_at  timestamptz,                                                   -- when we asked for them
    staked     integer[]                                                      -- those of them that are staked, only for the label on their card
);
create index if not exists ww_wallets_player on public.ww_wallets (player, at);

/* A player has one code at a time. It is no secret: it only works for this player and this wallet. What is in the wallet moves on to
   ww_wallets when the code was right; until then the player doesn't get to know it. */
create table if not exists public.ww_codes (
    player     text primary key references public.ww_players (discord) on delete cascade,
    wallet     text not null check (wallet ~ '^0x[0-9a-f]{40}$'),
    code       text not null,
    until      timestamptz not null,
    whales     integer[],
    looked_at  timestamptz,
    staked     integer[]
);

create table if not exists public.ww_visits (
    id        uuid primary key default gen_random_uuid(),
    player    text not null references public.ww_players (discord) on delete cascade,
    key_hash  text not null unique check (key_hash ~ '^[0-9a-f]{64}$'),       -- the device keeps the key, we only keep its fingerprint
    token     text not null,                                                  -- lets us ask Discord for the role again. Locked with the key of the device: what is in here alone opens nothing
    at        timestamptz not null,
    until     timestamptz not null
);
create index if not exists ww_visits_player on public.ww_visits (player, at desc);
create index if not exists ww_visits_until on public.ww_visits (until);

create table if not exists public.ww_seats (
    player       text primary key references public.ww_players (discord) on delete cascade,
    visit        uuid not null references public.ww_visits (id) on delete cascade,
    ticket_hash  text not null check (ticket_hash ~ '^[0-9a-f]{64}$'),
    at           timestamptz not null,
    beat_at      timestamptz not null              -- the last sign of life
);
create index if not exists ww_seats_visit on public.ww_seats (visit);

create table if not exists public.ww_counts (
    what  text not null,
    who   text not null,                           -- a Discord ID, a fingerprint of a network, or '*' for everybody
    slot  timestamptz not null,
    n     integer not null default 0,
    primary key (what, who, slot)
);
create index if not exists ww_counts_slot on public.ww_counts (slot);

create table if not exists public.ww_state (
    what  text primary key,
    at    timestamptz not null
);

create table if not exists public.ww_old_names (
    id         bigint generated always as identity primary key,
    name       text not null,
    name_read  text not null,
    name_look  text not null,
    player     text,                               -- who had it and may take it back; null: nobody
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

/* the list it begins with: START in names.ts. From then on it is the owner's, on the admin page: when this file runs once more, it
   leaves the list alone. */
insert into public.ww_reserved (name, inside) select * from (values
    ('Admin', true), ('Administrator', true), ('Mod', true), ('Moderator', true), ('Official', true), ('Staff', true),
    ('SSoW', false), ('Secret Society', false), ('Whale World', false), ('Team', false), ('Support', false),
    ('Owner', false), ('Founder', false), ('Dev', false),
    ('Champ', false), ('Sir Champ', false), ('Doc', false), ('deeznutsron', false)
) as start (name, inside) where not exists (select 1 from public.ww_reserved);

alter table public.ww_players   enable row level security;
alter table public.ww_wallets   enable row level security;
alter table public.ww_codes     enable row level security;
alter table public.ww_visits    enable row level security;
alter table public.ww_seats     enable row level security;
alter table public.ww_counts    enable row level security;
alter table public.ww_state     enable row level security;
alter table public.ww_old_names enable row level security;
alter table public.ww_reserved  enable row level security;
revoke all on public.ww_players, public.ww_wallets, public.ww_codes, public.ww_visits, public.ww_seats, public.ww_counts, public.ww_state, public.ww_old_names, public.ww_reserved
    from public, anon, authenticated;
revoke all on sequence public.ww_old_names_id_seq from public, anon, authenticated;
grant select, insert, update, delete on public.ww_players, public.ww_wallets, public.ww_codes, public.ww_visits, public.ww_seats, public.ww_counts, public.ww_state, public.ww_old_names, public.ww_reserved
    to service_role;

-- ------------------------------------------------------------
-- Limits, the owner's switches, and jobs that only one request at
-- a time should do.
-- ------------------------------------------------------------

/* Counts one more for each of these, [{ what, who, slot, most }] → 0. Or for none of them, and says which one is full (the first is
   1): who is refused uses up nothing, neither their own tries nor those of others. Everybody together ('*') comes first in the
   list, then one player, then their network: always in this order, so that nobody waits for each other. */
create or replace function public.ww_count(p_all jsonb)
returns integer
language plpgsql security definer set search_path = public as $$
declare
    one record;
    at_ integer := 0;
begin
    for one in select e.nr, e.x ->> 'what' as what, e.x ->> 'who' as who, (e.x ->> 'slot')::timestamptz as slot, (e.x ->> 'most')::int as most
        from jsonb_array_elements(p_all) with ordinality as e(x, nr) order by e.nr loop
        at_ := one.nr;
        insert into ww_counts as c (what, who, slot, n) values (one.what, one.who, one.slot, 1)
        on conflict (what, who, slot) do update set n = c.n + 1 where c.n < one.most;
        if not found then raise exception 'full'; end if;       -- takes back what was counted before it
    end loop;
    return 0;
exception when raise_exception then
    return at_;
end $$;

/* gives tries back: the password was right, or somebody with the role came in */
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

/* since when the gate is 'closed' (null: it is open), since when only whales in 'checked' wallets count (null: any number does), and
   what ran when */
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

/* Throws away what is over. Whoever came in, never picked a name and was not here for 30 days is forgotten. */
create or replace function public.ww_sweep(p_now timestamptz)
returns void
language plpgsql security definer set search_path = public as $$
begin
    delete from ww_visits where until <= p_now;
    delete from ww_seats where beat_at < p_now - interval '1 day';
    delete from ww_codes where until <= p_now;
    delete from ww_counts where slot < p_now - case when what like '% day' then interval '1 day' else interval '2 hours' end;
    delete from ww_old_names where until <= p_now;
    delete from ww_players p where p.first_at is null and p.seen_at < p_now - interval '30 days' and not exists (select 1 from ww_visits v where v.player = p.discord);
end $$;

-- ------------------------------------------------------------
-- Logging in, and the holder role
-- ------------------------------------------------------------

create or replace function public.ww_lock(p_player text)
returns void
language sql security definer set search_path = public as $$
    select pg_advisory_xact_lock(hashtext('ww_player'), hashtext(p_player));
$$;

/* A player with the role has logged in. p_asked: when Discord was asked. One player has 10 visits at the most, the oldest go first. */
create or replace function public.ww_login(p_player text, p_handle text, p_shown text, p_nick text, p_key_hash text, p_token text, p_asked timestamptz, p_now timestamptz, p_until timestamptz)
returns void
language plpgsql security definer set search_path = public as $$
begin
    perform ww_lock(p_player);
    insert into ww_players as p (discord, handle, shown, nick, at, checked_at, seen_at) values (p_player, p_handle, p_shown, p_nick, p_now, p_asked, p_now)
    on conflict (discord) do update set handle = p_handle, shown = p_shown, nick = p_nick, checked_at = greatest(p.checked_at, p_asked), seen_at = p_now;
    insert into ww_visits (player, key_hash, token, at, until) values (p_player, p_key_hash, p_token, p_now, p_until);
    delete from ww_visits where id in (select id from ww_visits where player = p_player order by at desc, id offset 10);
end $$;

create or replace function public.ww_visit(p_key_hash text, p_now timestamptz)
returns jsonb
language sql stable security definer set search_path = public as $$
    select jsonb_build_object('id', v.id, 'player', v.player, 'token', v.token, 'as', p.handle, 'checked_at', extract(epoch from p.checked_at) * 1000)
    from ww_visits v join ww_players p on p.discord = v.player where v.key_hash = p_key_hash and v.until > p_now;
$$;

/* "Sign out", here or (p_all) on all devices: the visit is gone, and with it its place. Gives back the locked token when it was the
   last visit of this player, null otherwise: Discord ends all tokens of a player together. */
create or replace function public.ww_visit_end(p_key_hash text, p_all boolean, p_now timestamptz)
returns text
language plpgsql security definer set search_path = public as $$
declare
    v ww_visits;
begin
    select * into v from ww_visits where key_hash = p_key_hash;
    if v.id is null then return null; end if;
    perform ww_lock(v.player);
    delete from ww_visits where id = v.id or (p_all and player = v.player);
    return case when exists (select 1 from ww_visits where player = v.player and until > p_now) then null else v.token end;
end $$;

/* Discord was asked at p_asked and said: this player has the role */
create or replace function public.ww_role(p_player text, p_asked timestamptz)
returns void
language sql security definer set search_path = public as $$
    update ww_players set checked_at = p_asked where discord = p_player and checked_at < p_asked;
$$;

/* and here: no role any more. Out on all devices. The name stays theirs. Not when a newer answer said something else. */
create or replace function public.ww_role_lost(p_player text, p_asked timestamptz)
returns void
language plpgsql security definer set search_path = public as $$
begin
    perform ww_lock(p_player);
    delete from ww_visits where player = p_player and exists (select 1 from ww_players where discord = p_player and checked_at <= p_asked);
end $$;

-- ------------------------------------------------------------
-- Which whale, and the place in town: one per player. The newest
-- ticket is the only one that works. After 12 minutes without a sign
-- of life a player does not count as "in town" any more.
-- ------------------------------------------------------------

/* is this whale in a wallet that the player has proven? */
create or replace function public.ww_owns(p_player text, p_whale integer)
returns boolean
language sql stable security definer set search_path = public as $$
    select exists (select 1 from ww_wallets where player = p_player and p_whale = any (whales));
$$;

/* false: only checked whales count, and this one is not in the player's wallets. Then nothing changes. */
create or replace function public.ww_whale_set(p_player text, p_whale integer)
returns boolean
language plpgsql security definer set search_path = public as $$
begin
    if ww_when('checked') is not null and not ww_owns(p_player, p_whale) then return false; end if;
    update ww_players set whale = p_whale where discord = p_player;
    return true;
end $$;

/* no whale or no name, no place in town: null, or 'whale_first', 'name_first', or 'name_again' when the owner took the name away.
   While only checked whales count, any other one is as good as none. */
create or replace function public.ww_missing(p_player text)
returns text
language sql stable security definer set search_path = public as $$
    select case when whale is null or (ww_when('checked') is not null and not ww_owns(discord, whale)) then 'whale_first' when name is not null then null when first_at is not null then 'name_again' else 'name_first' end
    from ww_players where discord = p_player;
$$;

/* 'ok', or what is missing, or 'signed_out': the visit has ended in the meantime */
create or replace function public.ww_sit(p_player text, p_visit uuid, p_ticket_hash text, p_now timestamptz)
returns text
language plpgsql security definer set search_path = public as $$
begin
    perform ww_lock(p_player);
    if not exists (select 1 from ww_visits where id = p_visit and player = p_player) then return 'signed_out'; end if;
    if ww_missing(p_player) is not null then return ww_missing(p_player); end if;
    insert into ww_seats (player, visit, ticket_hash, at, beat_at) values (p_player, p_visit, p_ticket_hash, p_now, p_now)
    on conflict (player) do update set visit = excluded.visit, ticket_hash = excluded.ticket_hash, at = excluded.at, beat_at = excluded.beat_at;
    update ww_players set seen_at = p_now where discord = p_player;
    return 'ok';
end $$;

/* a sign of life. 'ok', 'elsewhere' (the same player came in with a newer ticket), 'gone' (no place any more: come in again), or
   what is missing: then the place is gone too */
create or replace function public.ww_beat(p_player text, p_visit uuid, p_ticket_hash text, p_now timestamptz)
returns text
language plpgsql security definer set search_path = public as $$
declare
    s ww_seats;
begin
    perform ww_lock(p_player);
    select * into s from ww_seats where player = p_player;
    if s.player is null then return 'gone'; end if;
    if s.visit <> p_visit or s.ticket_hash <> p_ticket_hash then return 'elsewhere'; end if;
    if ww_missing(p_player) is not null then
        delete from ww_seats where player = p_player;
        return ww_missing(p_player);
    end if;
    update ww_seats set beat_at = p_now where player = p_player;
    update ww_players set seen_at = p_now where discord = p_player;
    return 'ok';
end $$;

-- ------------------------------------------------------------
-- Wallets, and the codes that prove them
-- ------------------------------------------------------------

/* the whales in an answer of the indexer, which was asked at p_asked. null: there was none */
create or replace function public.ww_list(p_whales jsonb, p_asked timestamptz)
returns integer[]
language sql immutable security definer set search_path = public as $$
    select case when p_asked is not null then array(select w::int from jsonb_array_elements_text(p_whales) w) end;
$$;

/* Makes this the open code of the player. When there is one for this wallet already, that one stays: it may be in the bio by now.
   p_whales, p_asked: what is in the wallet, or null, null.
   'ok', 'mine' (this wallet is proven already) or 'full' (the player has as many as one may have) */
create or replace function public.ww_code_new(p_player text, p_wallet text, p_code text, p_most integer, p_now timestamptz, p_until timestamptz, p_whales jsonb, p_asked timestamptz, p_staked jsonb default '[]')
returns text
language plpgsql security definer set search_path = public as $$
begin
    perform ww_lock(p_player);
    if exists (select 1 from ww_wallets where wallet = p_wallet and player = p_player) then return 'mine'; end if;
    if (select count(*) from ww_wallets where player = p_player) >= p_most then return 'full'; end if;
    delete from ww_codes where player = p_player and (wallet <> p_wallet or until <= p_now);
    insert into ww_codes as c (player, wallet, code, until, whales, looked_at, staked) values (p_player, p_wallet, p_code, p_until, ww_list(p_whales, p_asked), p_asked, ww_list(p_staked, p_asked))
    on conflict (player) do update set whales = excluded.whales, looked_at = excluded.looked_at, staked = excluded.staked where excluded.looked_at is not null and (c.looked_at is null or c.looked_at < excluded.looked_at);
    return 'ok';
end $$;

/* the open code: { wallet, code, until }, or null */
create or replace function public.ww_code(p_player text, p_now timestamptz)
returns jsonb
language sql stable security definer set search_path = public as $$
    select jsonb_build_object('wallet', wallet, 'code', code, 'until', extract(epoch from until) * 1000) from ww_codes where player = p_player and until > p_now;
$$;

/* This code was in the bio of this wallet: the wallet is theirs now, whoever had it before. Every code works once. Of two lists of the
   whales in it the newer one counts.
   'ok', 'full', or 'over': it is not the open code any more */
create or replace function public.ww_wallet_add(p_player text, p_wallet text, p_code text, p_most integer, p_now timestamptz)
returns text
language plpgsql security definer set search_path = public as $$
declare
    c ww_codes;
begin
    perform ww_lock(p_player);
    if (select count(*) from ww_wallets where player = p_player and wallet <> p_wallet) >= p_most then return 'full'; end if;
    delete from ww_codes where player = p_player and wallet = p_wallet and code = p_code returning * into c;
    if c.player is null then return 'over'; end if;
    insert into ww_wallets (wallet, player, at) values (p_wallet, p_player, p_now)
    on conflict (wallet) do update set player = p_player, at = p_now;
    update ww_wallets set whales = c.whales, looked_at = c.looked_at, staked = c.staked where wallet = p_wallet and c.looked_at is not null and (looked_at is null or looked_at < c.looked_at);
    return 'ok';
end $$;

create or replace function public.ww_wallet_drop(p_player text, p_wallet text)
returns void
language sql security definer set search_path = public as $$
    delete from ww_wallets where wallet = p_wallet and player = p_player;
$$;

/* the wallets of this player whose whales were last looked up before p_before, or never. The one that waits longest comes first */
create or replace function public.ww_to_look(p_player text, p_before timestamptz)
returns jsonb
language sql stable security definer set search_path = public as $$
    select coalesce(jsonb_agg(wallet order by looked_at nulls first, at, wallet), '[]') from ww_wallets where player = p_player and (looked_at is null or looked_at < p_before);
$$;

/* the indexer was asked at p_at and said: these whales are in it. Not when somebody else has the wallet by now, or a newer answer is here. */
create or replace function public.ww_looked(p_player text, p_wallet text, p_whales jsonb, p_at timestamptz, p_staked jsonb default '[]')
returns void
language sql security definer set search_path = public as $$
    update ww_wallets set whales = ww_list(p_whales, p_at), looked_at = p_at, staked = ww_list(p_staked, p_at)
        where wallet = p_wallet and player = p_player and (looked_at is null or looked_at < p_at);
$$;

/* nobody could look into these wallets since p_before: what was in them then doesn't count any more */
create or replace function public.ww_too_old(p_player text, p_before timestamptz)
returns void
language sql security definer set search_path = public as $$
    update ww_wallets set whales = null, staked = null where player = p_player and looked_at < p_before;
$$;

-- ------------------------------------------------------------
-- Usernames
-- ------------------------------------------------------------

/* What a player gets to know about themselves. you: the name tag, which others will see too. next: from when it can be changed
   (null: now); fix: until when typos can be corrected (null: that time is over). own: only for this player, never for others.
   check: do only checked whales count right now? */
create or replace function public.ww_you(p_player text, p_now timestamptz)
returns jsonb
language sql stable security definer set search_path = public as $$
    select jsonb_build_object(
        'you', jsonb_build_object('name', p.name, 'hidden', p.hidden, 'badge', p.badge,
            'next', case when p.name is null or f.typo or p.changed_at + interval '7 days' <= p_now then null
                else extract(epoch from p.changed_at + interval '7 days') * 1000 end,
            'fix', case when p.name is not null and f.typo then extract(epoch from p.first_at + interval '1 hour') * 1000 end),
        'own', jsonb_build_object('whale', p.whale, 'verified', ww_owns(p.discord, p.whale), 'as', p.handle, 'check', ww_when('checked') is not null, 'code', ww_code(p.discord, p_now),
            'wallets', (select coalesce(jsonb_agg(jsonb_build_object('wallet', w.wallet, 'whales', w.whales, 'staked', w.staked) order by w.at, w.wallet), '[]') from ww_wallets w where w.player = p.discord)))
    from ww_players p, lateral (select coalesce(p.first_at > p_now - interval '1 hour' and p.fixes < 5, false) as typo) f
    where p.discord = p_player;
$$;

/* Is a name free for this player? { state: 'free' | 'taken' | 'close' | 'resting' | 'banned', other, until } */
create or replace function public.ww_name_free(p_player text, p_name text, p_read text, p_look text, p_now timestamptz)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
    p ww_players;
    o ww_old_names;
begin
    select * into p from ww_players where discord <> p_player and (name_read = p_read or name_look = p_look)
        order by (lower(name) = lower(p_name)) desc limit 1;
    if p.discord is not null then
        return jsonb_build_object('state', case when lower(p.name) = lower(p_name) then 'taken' else 'close' end, 'other', p.name);
    end if;
    select * into o from ww_old_names where until > p_now and (name_read = p_read or name_look = p_look) and player is distinct from p_player
        order by until desc limit 1;
    if o.id is not null then
        return jsonb_build_object('state', case when o.until = 'infinity' then 'banned' else 'resting' end, 'other', o.name,
            'until', case when o.until = 'infinity' then null else extract(epoch from o.until) * 1000 end);
    end if;
    return jsonb_build_object('state', 'free');
end $$;

/* which of these names are free: [{ name, read, look }] → the names, in the same order */
create or replace function public.ww_names_free(p_player text, p_names jsonb, p_now timestamptz)
returns jsonb
language sql stable security definer set search_path = public as $$
    select coalesce(jsonb_agg(n.one ->> 'name' order by n.nr), '[]')
    from jsonb_array_elements(p_names) with ordinality n(one, nr)
    where ww_name_free(p_player, n.one ->> 'name', n.one ->> 'read', n.one ->> 'look', p_now) ->> 'state' = 'free';
$$;

/* the old name rests for 30 days; only the same player may take it back */
create or replace function public.ww_name_rest(p_player text, p_until timestamptz, p_nobody boolean)
returns void
language sql security definer set search_path = public as $$
    insert into ww_old_names (name, name_read, name_look, player, until)
        select name, name_read, name_look, case when p_nobody then null else discord end, p_until from ww_players where discord = p_player and name is not null;
$$;

/* A player picks or changes the name. { state: 'ok' | 'same' | 'early' | 'taken' | 'close' | 'resting' | 'banned', ... } */
create or replace function public.ww_name_set(p_player text, p_name text, p_read text, p_look text, p_now timestamptz)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
    p ww_players;
    typo boolean;
    free jsonb;
begin
    perform pg_advisory_xact_lock(hashtext('ww_names'));                      -- one name at a time: nobody is faster than the checks
    select * into p from ww_players where discord = p_player;
    typo := coalesce(p.first_at > p_now - interval '1 hour' and p.fixes < 5, false);
    if p.name = p_name then return jsonb_build_object('state', 'same'); end if;
    if p.name is not null and not typo and p.changed_at + interval '7 days' > p_now then
        return jsonb_build_object('state', 'early', 'next', extract(epoch from p.changed_at + interval '7 days') * 1000);
    end if;
    free := ww_name_free(p_player, p_name, p_read, p_look, p_now);
    if free ->> 'state' <> 'free' then return free; end if;
    if not typo then perform ww_name_rest(p_player, p_now + interval '30 days', false); end if;       -- a name with a typo keeps nothing from others
    delete from ww_old_names where player = p_player and (name_read = p_read or name_look = p_look);
    update ww_players set name = p_name, name_read = p_read, name_look = p_look, changed_at = p_now, first_at = coalesce(first_at, p_now),
        fixes = fixes + case when typo and name is not null then 1 else 0 end where discord = p_player;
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
    select jsonb_build_object('id', p.discord, 'discord', jsonb_build_object('name', p.handle, 'shown', p.shown, 'nick', p.nick),
        'name', p.name, 'hidden', p.hidden, 'badge', p.badge, 'whale', p.whale, 'verified', ww_owns(p.discord, p.whale),
        'wallets', (select count(*) from ww_wallets w where w.player = p.discord),
        'changed', extract(epoch from p.changed_at) * 1000, 'seen', extract(epoch from p.seen_at) * 1000, 'checked', extract(epoch from p.checked_at) * 1000,
        'here', exists (select 1 from ww_seats s where s.player = p.discord and s.beat_at > p_now - interval '12 minutes'));
$$;

/* Players by the number of the whale, by the ID of the Discord account, or by a part of a name: in town, also of what it looks like
   (p_read, p_look), or at Discord. With none of these all who have a name. The newest names first, but before them the account with
   that very username: only one can have it, while everybody can call themselves like that. */
create or replace function public.ww_admin_players(p_whale integer, p_id text, p_text text, p_read text, p_look text, p_offset integer, p_now timestamptz)
returns jsonb
language sql stable security definer set search_path = public as $$
    with fits as (
        select p.*, coalesce(lower(p.handle) = lower(p_text), false) as exact from ww_players p
        where (p_whale is null and p_id is null and p_text is null and p.name is not null)
            or p.whale = p_whale or p.discord = p_id
            or (p_text is not null and exists (select 1 from unnest(array[p.name, p.handle, p.shown, p.nick]) n where strpos(lower(n), lower(p_text)) > 0))
            or strpos(p.name_read, p_read) > 0 or strpos(p.name_look, p_look) > 0
    )
    select jsonb_build_object('total', (select count(*) from fits), 'rows', coalesce((
        select jsonb_agg(ww_admin_row(p, p_now) order by f.exact desc, f.changed_at desc nulls last, f.discord)
        from (select * from fits order by exact desc, changed_at desc nulls last, discord limit 50 offset p_offset) f join ww_players p on p.discord = f.discord), '[]'));
$$;

create or replace function public.ww_admin_hide(p_player text, p_hidden boolean)
returns boolean
language plpgsql security definer set search_path = public as $$
begin
    update ww_players set hidden = p_hidden where discord = p_player and name is not null;
    return found;
end $$;

/* The name is taken away for good: nobody can use it again, and the player picks a new one. 'ok', 'nobody', or 'changed' when
   the player has another name by now. */
create or replace function public.ww_admin_reset(p_player text, p_name text)
returns text
language plpgsql security definer set search_path = public as $$
declare
    now_ text;
begin
    perform pg_advisory_xact_lock(hashtext('ww_names'));
    select name into now_ from ww_players where discord = p_player;
    if now_ is null then return 'nobody'; end if;
    if now_ <> p_name then return 'changed'; end if;
    perform ww_name_rest(p_player, 'infinity', true);
    update ww_players set name = null, name_read = null, name_look = null, hidden = false where discord = p_player;
    return 'ok';
end $$;

/* The owner gives a name, also a reserved one. The player's 7 days begin now. The same states as ww_name_set, and 'nobody'. */
create or replace function public.ww_admin_give(p_player text, p_name text, p_read text, p_look text, p_badge boolean, p_now timestamptz)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
    p ww_players;
    free jsonb;
begin
    perform pg_advisory_xact_lock(hashtext('ww_names'));
    select * into p from ww_players where discord = p_player;
    if p.discord is null then return jsonb_build_object('state', 'nobody'); end if;
    if p.name is distinct from p_name then
        free := ww_name_free(p_player, p_name, p_read, p_look, p_now);
        if free ->> 'state' in ('taken', 'close') then return free; end if;   -- somebody has it; a resting name may be given
        perform ww_name_rest(p_player, p_now + interval '30 days', false);
        delete from ww_old_names where name_read = p_read or name_look = p_look;
        /* fixes = 5: a given name has no typos, so the hour for them is over */
        update ww_players set name = p_name, name_read = p_read, name_look = p_look, changed_at = p_now, first_at = coalesce(first_at, p_now), fixes = 5 where discord = p_player;
    end if;
    update ww_players set badge = p_badge, hidden = false where discord = p_player;
    return jsonb_build_object('state', 'ok');
end $$;

create or replace function public.ww_admin_badge(p_player text, p_badge boolean)
returns boolean
language plpgsql security definer set search_path = public as $$
begin
    update ww_players set badge = p_badge where discord = p_player;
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
    select coalesce(jsonb_agg(jsonb_build_object('name', name, 'whale', whale, 'badge', badge)), '[]') from ww_players where name is not null;
$$;

create or replace function public.ww_admin_town(p_now timestamptz)
returns jsonb
language sql stable security definer set search_path = public as $$
    select jsonb_build_object('closed', extract(epoch from ww_when('closed')) * 1000, 'check', extract(epoch from ww_when('checked')) * 1000,
        'here', (select count(*) from ww_seats where beat_at > p_now - interval '12 minutes'),
        'names', (select count(*) from ww_players where name is not null),
        'players', (select count(*) from ww_players));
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
