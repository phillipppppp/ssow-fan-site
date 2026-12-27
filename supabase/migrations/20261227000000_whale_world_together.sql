-- ============================================================
-- Whale World: whales that see each other.
--
-- Walking itself goes through our own small server at Cloudflare
-- (cloudflare/whale-town), never through this database. Here is only
-- who may go there: the owner's switch, who is a tester, and who
-- doesn't want to be seen. Only our own ww_ tables and functions
-- change, and everything works as before while the switch is off.
-- It can run more than once.
-- ============================================================

alter table public.ww_players add column if not exists unseen boolean not null default false;     -- the player doesn't want to be seen by the others
alter table public.ww_players add column if not exists tester boolean not null default false;     -- may come in while only testers can

/* The switch: 'off', 'testers' or 'everybody'. It begins with off. */
create or replace function public.ww_mode()
returns text
language sql stable security definer set search_path = public as $$
    select case when ww_when('everybody') is not null then 'everybody' when ww_when('testers') is not null then 'testers' else 'off' end;
$$;
create or replace function public.ww_together(p_mode text, p_now timestamptz)
returns void
language plpgsql security definer set search_path = public as $$
begin
    perform ww_mark('everybody', case when p_mode = 'everybody' then p_now end);
    perform ww_mark('testers', case when p_mode = 'testers' then p_now end);
end $$;

/* What goes into the pass for the room, or null: this player gets none. Only with a name, and with a whale from a checked wallet. */
create or replace function public.ww_town_pass(p_player text)
returns jsonb
language sql stable security definer set search_path = public as $$
    select jsonb_build_object('name', case when p.hidden then 'Whale' else p.name end, 'badge', p.badge, 'whale', p.whale, 'unseen', p.unseen, 'tester', p.tester)
    from ww_players p
    where p.discord = p_player and p.name is not null and ww_owns(p.discord, p.whale) and (ww_mode() = 'everybody' or ww_mode() = 'testers' and p.tester);
$$;

create or replace function public.ww_unseen(p_player text, p_unseen boolean)
returns void
language sql security definer set search_path = public as $$
    update ww_players set unseen = p_unseen where discord = p_player;
$$;
create or replace function public.ww_admin_tester(p_player text, p_tester boolean)
returns boolean
language plpgsql security definer set search_path = public as $$
begin
    update ww_players set tester = p_tester where discord = p_player;
    return found;
end $$;

/* As before, and in own also unseen: do I hide? */
create or replace function public.ww_you(p_player text, p_now timestamptz)
returns jsonb
language sql stable security definer set search_path = public as $$
    select jsonb_build_object(
        'you', jsonb_build_object('name', p.name, 'hidden', p.hidden, 'badge', p.badge,
            'next', case when p.name is null or f.typo or p.changed_at + interval '7 days' <= p_now then null
                else extract(epoch from p.changed_at + interval '7 days') * 1000 end,
            'fix', case when p.name is not null and f.typo then extract(epoch from p.first_at + interval '1 hour') * 1000 end),
        'own', jsonb_build_object('whale', p.whale, 'verified', ww_owns(p.discord, p.whale), 'unseen', p.unseen, 'as', p.handle, 'check', ww_when('checked') is not null, 'code', ww_code(p.discord, p_now),
            'wallets', (select coalesce(jsonb_agg(jsonb_build_object('wallet', w.wallet, 'whales', w.whales, 'staked', w.staked) order by w.at, w.wallet), '[]') from ww_wallets w where w.player = p.discord)))
    from ww_players p, lateral (select coalesce(p.first_at > p_now - interval '1 hour' and p.fixes < 5, false) as typo) f
    where p.discord = p_player;
$$;

/* As before, and also who is a tester, and what the switch says. */
create or replace function public.ww_admin_row(p public.ww_players, p_now timestamptz)
returns jsonb
language sql stable security definer set search_path = public as $$
    select jsonb_build_object('id', p.discord, 'discord', jsonb_build_object('name', p.handle, 'shown', p.shown, 'nick', p.nick),
        'name', p.name, 'hidden', p.hidden, 'badge', p.badge, 'tester', p.tester, 'whale', p.whale, 'verified', ww_owns(p.discord, p.whale),
        'wallets', (select count(*) from ww_wallets w where w.player = p.discord),
        'changed', extract(epoch from p.changed_at) * 1000, 'seen', extract(epoch from p.seen_at) * 1000, 'checked', extract(epoch from p.checked_at) * 1000,
        'here', exists (select 1 from ww_seats s where s.player = p.discord and s.beat_at > p_now - interval '12 minutes'));
$$;

create or replace function public.ww_admin_town(p_now timestamptz)
returns jsonb
language sql stable security definer set search_path = public as $$
    select jsonb_build_object('closed', extract(epoch from ww_when('closed')) * 1000, 'check', extract(epoch from ww_when('checked')) * 1000,
        'here', (select count(*) from ww_seats where beat_at > p_now - interval '12 minutes'),
        'names', (select count(*) from ww_players where name is not null),
        'players', (select count(*) from ww_players),
        'together', ww_mode(), 'testers', (select count(*) from ww_players where tester));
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
