-- ============================================================
-- Whale World: the owner's switch for the snowballs.
--
-- Who picks up and throws goes through our small server at Cloudflare
-- (cloudflare/whale-town) and is never kept. Here is only the switch, a
-- fourth one beside those for walking and the chat. Only our own ww_
-- functions change, there is no new table, and everything works as
-- before while it is off. It can run more than once.
-- ============================================================

/* 'off', 'testers' or 'everybody'. It begins with off. */
create or replace function public.ww_snow()
returns text
language sql stable security definer set search_path = public as $$
    select case when ww_when('snow everybody') is not null then 'everybody' when ww_when('snow testers') is not null then 'testers' else 'off' end;
$$;
create or replace function public.ww_snow_set(p_mode text, p_now timestamptz)
returns void
language plpgsql security definer set search_path = public as $$
begin
    perform ww_mark('snow everybody', case when p_mode = 'everybody' then p_now end);
    perform ww_mark('snow testers', case when p_mode = 'testers' then p_now end);
end $$;

/* As before, and also: may this player throw snowballs? */
create or replace function public.ww_room_pass(p_player text, p_room text, p_now timestamptz)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
    v jsonb := ww_town_pass(p_player);
begin
    if v is null then return null; end if;
    update ww_players set room = p_room where discord = p_player and room is distinct from p_room;
    return v || (select jsonb_build_object('talk', ww_chat() = 'everybody' or ww_chat() = 'testers' and p.tester, 'quiet', ww_quiet(p.quiet_until, p_now),
        'snow', ww_snow() = 'everybody' or ww_snow() = 'testers' and p.tester) from ww_players p where p.discord = p_player);
end $$;

/* As before, and also the switch of the snowballs. */
create or replace function public.ww_admin_town(p_now timestamptz)
returns jsonb
language sql stable security definer set search_path = public as $$
    select jsonb_build_object('closed', extract(epoch from ww_when('closed')) * 1000, 'check', extract(epoch from ww_when('checked')) * 1000,
        'here', (select count(*) from ww_seats where beat_at > p_now - interval '12 minutes'),
        'names', (select count(*) from ww_players where name is not null),
        'players', (select count(*) from ww_players),
        'together', ww_mode(), 'testers', (select count(*) from ww_players where tester),
        'chat', ww_chat(), 'snow', ww_snow(), 'reports', (select count(distinct message) from ww_reports where at >= p_now - interval '30 days'));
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
