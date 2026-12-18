-- Whallion milestone E: speed and theme days. Only adds:
--   wh_days.size   the day's bank size (the home screen's size line), worked out once
--                  by wh_day_size and cleared by a bank upload
--   wh_day_size    returns the day's stored size, working it out (wh_pool_size,
--                  unchanged) the first time it's asked for that day
-- Every wh_* function stays for the service role only.

alter table public.wh_days add column if not exists size jsonb;

-- The bank size for the home screen, stored with the day: wh_pool_size counts every
-- answer (0.5-2 s on the live database), so it's worked out once a day, not once per
-- fresh copy of the function. A day not made yet gets the size and nothing is stored
-- (only a day that exists has its Daily prompts picked, which the size leaves out).
create or replace function public.wh_day_size(p_day date)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
    v jsonb;
begin
    select size into v from wh_days where day = p_day;
    -- no day yet: its Daily prompts aren't picked, so the size isn't the day's; nothing is stored
    if not found then return wh_pool_size(p_day); end if;
    if v is not null then return v; end if;
    v := wh_pool_size(p_day);
    update wh_days set size = v where day = p_day;
    return v;
end $$;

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
