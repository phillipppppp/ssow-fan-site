-- ============================================================
-- Whale Road: the score list is a name and a score.
--
-- * wr_leaderboard keeps only what the page shows. The two columns
--   that go were copies, kept in wr_players and wr_runs as well.
-- * The page may read four of its columns: player_id and updated_at
--   are there for the live updates and the order.
-- * Signing in with a wallet is paused (whale-road/handler.ts), so
--   the sign-ins made that way end here. Every player keeps their
--   name, coins, power-ups and scores.
-- * Poker and pool: a game that is stored already shows its players'
--   whales the way new games do, as a picture.
--
-- Order: the functions first (whale-road, poker, pool, whale-2048),
-- then this, in one piece: it goes through whole or not at all.
-- ============================================================

-- Record a replayed run, as before, without the two columns.
create or replace function public.wr_finish(
    p_run uuid, p_player uuid, p_score integer, p_coins integer,
    p_ticks integer, p_suspect boolean, p_tells jsonb
)
returns table (best integer, rank bigint, coins integer)
language plpgsql security definer set search_path = public as $$
declare
    r wr_runs%rowtype;
    pl wr_players%rowtype;
begin
    update wr_runs set
        finished_at = now(), score = p_score, coins = p_coins,
        ticks = p_ticks, suspect = p_suspect, tells = p_tells
    where id = p_run and player_id = p_player and finished_at is null
    returning * into r;
    if not found then
        raise exception 'run already finished or not yours';
    end if;

    update wr_players set coins = wr_players.coins + greatest(p_coins, 0)
        where id = p_player returning * into pl;

    if not p_suspect then
        insert into wr_leaderboard as lb (player_id, username, score, run_id, updated_at)
        values (pl.id, pl.username::text, p_score, r.id, now())
        on conflict (player_id) do update set
            username = excluded.username, score = excluded.score,
            run_id = excluded.run_id, updated_at = excluded.updated_at
        where lb.score < excluded.score;
    end if;

    return query
    select lb.score,
           (select count(*) + 1 from wr_leaderboard o where o.score > lb.score),
           pl.coins
    from wr_leaderboard lb where lb.player_id = p_player
    union all
    select null::integer, null::bigint, pl.coins
    where not exists (select 1 from wr_leaderboard where player_id = p_player)
    limit 1;
end $$;

revoke execute on function public.wr_finish(uuid, uuid, integer, integer, integer, boolean, jsonb) from public, anon, authenticated;
grant execute on function public.wr_finish(uuid, uuid, integer, integer, integer, boolean, jsonb) to service_role;

alter table public.wr_leaderboard
    drop column if exists wallet,
    drop column if exists whale_id;

revoke select on public.wr_leaderboard from anon, authenticated;
grant select (player_id, username, score, updated_at) on public.wr_leaderboard to anon, authenticated;

delete from public.wr_sessions s
 using public.wr_players p
 where p.id = s.player_id and p.wallet is not null;

do $$
declare
    place text;
    list text;
begin
    foreach place in array array['pk_public', 'pl_public'] loop
        foreach list in array array['players', 'entrants'] loop
            execute format($f$
                update public.%1$I t set data = jsonb_set(t.data, array[%2$L], (
                    select jsonb_agg(case
                        when jsonb_typeof(who) <> 'object' then who
                        when who #>> '{avatar,kind}' = 'og' then jsonb_set(who - 'whale', '{avatar}', '{"kind": "og"}')
                        else who - 'whale' end order by n)
                    from jsonb_array_elements(t.data -> %2$L) with ordinality as e(who, n)))
                where case when jsonb_typeof(t.data -> %2$L) = 'array' then jsonb_array_length(t.data -> %2$L) > 0 else false end
            $f$, place, list);
        end loop;
    end loop;
end $$;
