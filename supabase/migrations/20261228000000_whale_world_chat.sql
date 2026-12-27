-- ============================================================
-- Whale World: the chat.
--
-- What people say never comes by here: it goes through our small server
-- at Cloudflare (cloudflare/whale-town), which keeps nothing. Here is
-- only the owner's switch for it, who may not write for a while, and the
-- messages that somebody has reported, for 30 days. Only our own ww_
-- tables and functions change, and everything works as before while the
-- chat is off. It can run more than once.
-- ============================================================

alter table public.ww_players add column if not exists quiet_until timestamptz;       -- may only read in the chat until then; 'infinity': banned from it
alter table public.ww_players add column if not exists room text;                      -- the made-up word that stands for this player at Cloudflare, see room.ts
create unique index if not exists ww_players_room on public.ww_players (room);

/* one row for everybody who reported a message */
create table if not exists public.ww_reports (
    id       bigint generated always as identity primary key,
    message  text not null check (message ~ '^[0-9a-f]{12}$'),                         -- the number it had in the room
    words    text not null check (char_length(words) between 1 and 1000),
    said_at  timestamptz not null,
    player   text not null references public.ww_players (discord) on delete cascade,   -- who said it, and the name that the others saw
    name     text not null check (char_length(name) <= 32),
    by       text not null references public.ww_players (discord) on delete cascade,   -- who reported it
    by_name  text not null check (char_length(by_name) <= 32),
    at       timestamptz not null,
    unique (message, by)
);
create index if not exists ww_reports_at on public.ww_reports (at);
create index if not exists ww_reports_player on public.ww_reports (player);
create index if not exists ww_reports_by on public.ww_reports (by);
alter table public.ww_reports enable row level security;
revoke all on public.ww_reports from public, anon, authenticated;
revoke all on sequence public.ww_reports_id_seq from public, anon, authenticated;
grant select, insert, update, delete on public.ww_reports to service_role;

/* The switch of the chat: 'off', 'testers' or 'everybody'. It begins with off. */
create or replace function public.ww_chat()
returns text
language sql stable security definer set search_path = public as $$
    select case when ww_when('chat everybody') is not null then 'everybody' when ww_when('chat testers') is not null then 'testers' else 'off' end;
$$;
create or replace function public.ww_chat_set(p_mode text, p_now timestamptz)
returns void
language plpgsql security definer set search_path = public as $$
begin
    perform ww_mark('chat everybody', case when p_mode = 'everybody' then p_now end);
    perform ww_mark('chat testers', case when p_mode = 'testers' then p_now end);
end $$;

/* Until when somebody may only read, in ms, or null. Banned: until the year 9999. */
create or replace function public.ww_quiet(p_until timestamptz, p_now timestamptz)
returns bigint
language sql immutable security definer set search_path = public as $$
    select case when p_until is null or p_until <= p_now then null when p_until = 'infinity' then 253402300799000 else (extract(epoch from p_until) * 1000)::bigint end;
$$;

/* What goes into the pass for the room, as ww_town_pass says, and for the chat: may this player take part, and until when only read? */
create or replace function public.ww_room_pass(p_player text, p_room text, p_now timestamptz)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
    v jsonb := ww_town_pass(p_player);
begin
    if v is null then return null; end if;
    update ww_players set room = p_room where discord = p_player and room is distinct from p_room;
    return v || (select jsonb_build_object('talk', ww_chat() = 'everybody' or ww_chat() = 'testers' and p.tester, 'quiet', ww_quiet(p.quiet_until, p_now)) from ww_players p where p.discord = p_player);
end $$;

/* Somebody reports a message. The room has told us what was said and by whom, so nobody can make one up. false: we don't know who said it. */
create or replace function public.ww_report(p_by text, p_message text, p_words text, p_said timestamptz, p_room text, p_name text, p_now timestamptz)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
    v_player text := (select discord from ww_players where room = p_room);
begin
    if v_player is null or v_player = p_by then return false; end if;
    insert into ww_reports (message, words, said_at, player, name, by, by_name, at)
        select p_message, p_words, p_said, v_player, p_name, p_by, coalesce(p.name, '?'), p_now from ww_players p where p.discord = p_by
        on conflict (message, by) do nothing;
    return true;
end $$;

/* ---------- the admin page ---------- */

create or replace function public.ww_admin_quiet(p_player text, p_until timestamptz)
returns boolean
language plpgsql security definer set search_path = public as $$
begin
    update ww_players set quiet_until = p_until where discord = p_player;
    return found;
end $$;

/* The reported messages, the newest report first, each once and with everybody who reported it. What is older than 30 days is gone. */
create or replace function public.ww_admin_reports(p_now timestamptz)
returns jsonb
language plpgsql security definer set search_path = public as $$
begin
    delete from ww_reports where at < p_now - interval '30 days';
    return jsonb_build_object('total', (select count(distinct message) from ww_reports), 'rows', coalesce((
        select jsonb_agg(jsonb_build_object('message', m.message, 'words', m.words, 'said', extract(epoch from m.said_at) * 1000, 'at', extract(epoch from m.last) * 1000, 'as', m.name, 'by', m.who, 'player', ww_admin_row(p, p_now)) order by m.last desc, m.message)
        from (select r.message, min(r.words) as words, min(r.said_at) as said_at, min(r.player) as player, min(r.name) as name, max(r.at) as last, jsonb_agg(r.by_name order by r.at, r.id) as who
            from ww_reports r group by r.message order by max(r.at) desc, r.message limit 100) m join ww_players p on p.discord = m.player), '[]'));
end $$;
create or replace function public.ww_admin_report_drop(p_message text)
returns void
language sql security definer set search_path = public as $$
    delete from ww_reports where message = p_message;
$$;

/* As before, and also until when this player may only read. */
create or replace function public.ww_admin_row(p public.ww_players, p_now timestamptz)
returns jsonb
language sql stable security definer set search_path = public as $$
    select jsonb_build_object('id', p.discord, 'discord', jsonb_build_object('name', p.handle, 'shown', p.shown, 'nick', p.nick),
        'name', p.name, 'hidden', p.hidden, 'badge', p.badge, 'tester', p.tester, 'whale', p.whale, 'verified', ww_owns(p.discord, p.whale),
        'wallets', (select count(*) from ww_wallets w where w.player = p.discord),
        'changed', extract(epoch from p.changed_at) * 1000, 'seen', extract(epoch from p.seen_at) * 1000, 'checked', extract(epoch from p.checked_at) * 1000,
        'quiet', ww_quiet(p.quiet_until, p_now),
        'here', exists (select 1 from ww_seats s where s.player = p.discord and s.beat_at > p_now - interval '12 minutes'));
$$;

/* As before, and also the switch of the chat, and how many messages are reported. */
create or replace function public.ww_admin_town(p_now timestamptz)
returns jsonb
language sql stable security definer set search_path = public as $$
    select jsonb_build_object('closed', extract(epoch from ww_when('closed')) * 1000, 'check', extract(epoch from ww_when('checked')) * 1000,
        'here', (select count(*) from ww_seats where beat_at > p_now - interval '12 minutes'),
        'names', (select count(*) from ww_players where name is not null),
        'players', (select count(*) from ww_players),
        'together', ww_mode(), 'testers', (select count(*) from ww_players where tester),
        'chat', ww_chat(), 'reports', (select count(distinct message) from ww_reports where at >= p_now - interval '30 days'));
$$;

/* As before, and reported messages go after 30 days. */
create or replace function public.ww_sweep(p_now timestamptz)
returns void
language plpgsql security definer set search_path = public as $$
begin
    delete from ww_visits where until <= p_now;
    delete from ww_seats where beat_at < p_now - interval '1 day';
    delete from ww_codes where until <= p_now;
    delete from ww_counts where slot < p_now - case when what like '% day' then interval '1 day' else interval '2 hours' end;
    delete from ww_old_names where until <= p_now;
    delete from ww_reports where at < p_now - interval '30 days';
    delete from ww_players p where p.first_at is null and p.seen_at < p_now - interval '30 days' and not exists (select 1 from ww_visits v where v.player = p.discord);
end $$;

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
