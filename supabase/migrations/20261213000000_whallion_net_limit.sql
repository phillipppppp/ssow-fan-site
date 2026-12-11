-- ============================================================
-- Whallion: a very high daily cap per network.
--
-- The function counts the Daily Dives one network (a salted hash of
-- its address, never the address) has started today. The server
-- refuses a NEW Dive once that reaches 300; a player who already
-- started today can always carry on. Shared Wi-Fi and mobile data
-- never get near it; it's there to stop scripts from filling the
-- shared free plan. Only adds to Whallion's own objects.
-- ============================================================

create or replace function public.wh_net_dives(p_day date, p_net text)
returns integer
language sql stable security definer set search_path = public as $$
    select count(*)::integer from wh_dives where day = p_day and net = p_net;
$$;

revoke all on function public.wh_net_dives(date, text) from public, anon, authenticated;
grant execute on function public.wh_net_dives(date, text) to service_role;
