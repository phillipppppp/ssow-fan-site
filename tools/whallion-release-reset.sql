-- Whallion: the release-day reset. Run it ONCE, on release day, just before the page goes public.
--
-- It deletes everything made while testing: every dive, player and name, every day (so release
-- day is Dive #1), the review list (wh_unlisted; look through it first if you want to keep any
-- suggestions) and the daily salts. Every answer's count goes back to 0, and every prompt is
-- unused again. The answer bank stays: prompts, answers (approved ones too) and marks.
--
-- It only touches wh_* tables; nothing the other games use.
--   npx -y supabase@2.119.0 db query --linked --project-ref brinxceqiczxanmxvoph -f tools/whallion-release-reset.sql
begin;
delete from public.wh_dives;
delete from public.wh_unlisted;
delete from public.wh_players;
delete from public.wh_days;
delete from public.wh_salt;
update public.wh_answers set n = 0 where n <> 0;
update public.wh_prompts set last_daily = null where last_daily is not null;
commit;
