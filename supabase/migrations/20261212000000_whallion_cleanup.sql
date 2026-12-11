-- ============================================================
-- Whallion: a daily cleanup of dives nobody finished.
--
-- Every press of Dive makes a player row and a dive row, so a
-- script (or a lot of abandoned tabs) could fill the shared free
-- plan's database. Once a day, when the first visitor of the day
-- makes that day's row, this clears:
--   - unfinished dives from before yesterday (a dive started just
--     before midnight can still finish, so yesterday's stay), and
--   - unnamed players from before yesterday who have no dive left.
-- Finished dives, named players and the rarity counts never change.
--
-- No scheduler or extension: a trigger on Whallion's own wh_days
-- table. Only adds to Whallion's own objects.
-- ============================================================

create or replace function public.wh_cleanup()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
    delete from wh_dives where finished_at is null and day < new.day - 1;
    delete from wh_players p
    where p.name is null and p.created_at < new.day - 1
      and not exists (select 1 from wh_dives d where d.player_id = p.id);
    return null;
end;
$$;

drop trigger if exists wh_days_cleanup on public.wh_days;
create trigger wh_days_cleanup after insert on public.wh_days
    for each row execute function public.wh_cleanup();

revoke all on function public.wh_cleanup() from public, anon, authenticated;
grant execute on function public.wh_cleanup() to service_role;
