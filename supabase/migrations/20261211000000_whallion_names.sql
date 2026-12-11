-- ============================================================
-- Whallion: hide a name from the board.
--
-- Until the admin page (version 2), the owner hides a name in the
-- Supabase dashboard, either in the Table Editor (table wh_players,
-- tick "hidden") or in the SQL Editor:
--
--     update wh_players set hidden = true where name = 'The Name' returning name, hidden;
--
-- It lists the name it hid; an empty result means no name matched
-- (copy the name from the board). Names ignore capitals here. Set hidden = false to show it again.
-- A hidden player still plays and sees their own place; nobody else
-- sees the name, it isn't counted in anyone else's place, and it
-- stays hidden if they change it. Only adds to Whallion's own table.
-- ============================================================

alter table public.wh_players add column if not exists hidden boolean not null default false;

create or replace function public.wh_board(p_day date, p_limit integer)
returns table (player_id uuid, name text, depth integer, marks jsonb)
language sql stable security definer set search_path = public as $$
    select d.player_id, p.name::text, d.depth,
           (select coalesce(jsonb_agg(coalesce((e ->> 'tier')::int, 0)), '[]') from jsonb_array_elements(d.answers) e)
    from wh_dives d join wh_players p on p.id = d.player_id
    where d.day = p_day and d.mode = 'daily' and d.finished_at is not null and p.name is not null and not p.hidden
    order by d.depth desc, d.rarest asc nulls last, d.total_ms asc, d.finished_at asc
    limit p_limit;
$$;

-- your place that day, counting the named players on the board and you
create or replace function public.wh_place(p_day date, p_player uuid)
returns integer
language sql stable security definer set search_path = public as $$
    select x.r::integer from (
        select d.player_id, row_number() over (order by d.depth desc, d.rarest asc nulls last, d.total_ms asc, d.finished_at asc) as r
        from wh_dives d join wh_players p on p.id = d.player_id
        where d.day = p_day and d.mode = 'daily' and d.finished_at is not null
          and ((p.name is not null and not p.hidden) or d.player_id = p_player)
    ) x where x.player_id = p_player;
$$;

-- still only for the function
revoke execute on function public.wh_board(date, integer), public.wh_place(date, uuid) from public, anon, authenticated;
grant execute on function public.wh_board(date, integer), public.wh_place(date, uuid) to service_role;
