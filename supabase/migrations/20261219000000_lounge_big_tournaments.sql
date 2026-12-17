-- ============================================================
-- Cigar Lounge: tournaments of up to 60 players.
--
-- A tournament on several tables gets one public row per table
-- (pk_public_tables), so a move is sent only to the people at, or
-- watching, that table; pk_public then holds the slim tournament
-- (who is where, places, the clock). Tables and single-table
-- tournaments keep using pk_public alone, exactly as before.
--
-- This file only adds: nothing that exists is changed.
-- ============================================================

create table if not exists public.pk_public_tables (
    key         text primary key,               -- '<code>-<table no>', for one Realtime filter
    code        text not null references public.pk_tables(code) on delete cascade,
    no          integer not null,
    version     integer not null default 0,
    data        jsonb not null,
    updated_at  timestamptz not null default now()
);

create index if not exists pk_public_tables_code on public.pk_public_tables (code);

alter table public.pk_public_tables enable row level security;
revoke all on public.pk_public_tables from anon, authenticated;
grant select on public.pk_public_tables to anon, authenticated;
drop policy if exists pk_public_tables_read on public.pk_public_tables;
create policy pk_public_tables_read on public.pk_public_tables for select to anon, authenticated using (true);

-- live updates (the guard lets a plain Postgres, like the local test database, run this file too)
do $$
begin
    if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
       and not exists (select 1 from pg_publication_tables
                       where pubname = 'supabase_realtime' and tablename = 'pk_public_tables') then
        alter publication supabase_realtime add table public.pk_public_tables;
    end if;
end $$;

-- save a tournament on several tables: the state (if nobody saved in
-- between), the tournament row only if it changed (p_public null = it
-- didn't), and only the table rows that changed ([{ no, data }, ...])
create or replace function public.pk_save_t(p_code text, p_version integer, p_state jsonb, p_public jsonb, p_tables jsonb)
returns boolean
language plpgsql security definer set search_path = public as $$
declare
    r jsonb;
begin
    update pk_tables
       set state = p_state, version = p_version + 1, updated_at = now()
     where code = p_code and version = p_version;
    if not found then
        return false;
    end if;
    if p_public is not null then
        update pk_public
           set data = p_public, version = p_version + 1, updated_at = now()
         where code = p_code;
    end if;
    for r in select value from jsonb_array_elements(coalesce(p_tables, '[]'::jsonb)) loop
        insert into pk_public_tables (key, code, no, version, data, updated_at)
        values (p_code || '-' || (r ->> 'no'), p_code, (r ->> 'no')::integer, p_version + 1, r -> 'data', now())
        on conflict (key) do update
           set data = excluded.data, version = excluded.version, updated_at = excluded.updated_at;
    end loop;
    return true;
end $$;

revoke execute on function public.pk_save_t(text, integer, jsonb, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.pk_save_t(text, integer, jsonb, jsonb, jsonb) to service_role;
