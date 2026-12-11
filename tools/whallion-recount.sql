-- ============================================================
-- Whallion: rebuild every rarity count from the dives.
-- An answer's count is how many finished, unflagged Daily dives
-- gave it. Run once after milestone A goes live (the counts used to
-- be added answer by answer, so dives flagged as too fast when they
-- finished had already counted). Safe to run again at any time.
--   npx supabase@2.119.0 db query --linked --project-ref brinxceqiczxanmxvoph -f tools/whallion-recount.sql
-- ============================================================
begin;
update public.wh_answers a set n = coalesce(c.k, 0)
from public.wh_answers b
left join (select (e ->> 'answer_id')::bigint as aid, count(*)::integer as k
           from public.wh_dives d cross join lateral jsonb_array_elements(d.answers) e
           where d.mode = 'daily' and d.finished_at is not null and d.flagged is null
             and e ->> 'kind' = 'answer' and e ->> 'answer_id' is not null
           group by 1) c on c.aid = b.id
where a.id = b.id and a.n is distinct from coalesce(c.k, 0);
commit;
