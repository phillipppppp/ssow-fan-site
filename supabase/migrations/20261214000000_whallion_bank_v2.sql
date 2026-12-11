-- ============================================================
-- Whallion, version 2 milestone A: the bigger bank and two fixes.
-- Only adds: two columns with defaults, one trigger, and new
-- versions of five functions that do what they did before, plus:
--   wh_bundle   also gives each prompt's letter ("... starting with B")
--   wh_new_day  avoids two prompts with the same letter on one day
--   wh_reject   marks its "not" word as from review, so a bank
--               upload (which replaces only the bank's own words)
--               keeps it
--   wh_accept   refuses to overwrite a bank answer, or to add an
--               answer that matches one
-- and moves the rarity count to the end of a dive: a Daily dive adds
-- its answers to the counts when it finishes, unless it's flagged
-- (a dive answered faster than people type is flagged only when it
-- finishes, so counting earlier let it move the rarity). The
-- function stops counting answer by answer in the same release, and
-- tools/whallion-recount.sql then rebuilds every count once.
-- ============================================================

alter table public.wh_prompts add column if not exists letter text check (letter ~ '^[a-z]$');
alter table public.wh_marks add column if not exists source text not null default 'bank' check (source in ('bank', 'review'));

-- prompts with their answers (tiers from that day's fixed table), words and letter
create or replace function public.wh_bundle(p_ids jsonb, p_day date)
returns jsonb
language sql stable security definer set search_path = public as $$
    with ids as (select array(select jsonb_array_elements_text(p_ids)) as a)
    select coalesce(jsonb_agg(jsonb_build_object(
        'id', p.id, 'text', p.text, 'kind', p.kind, 'letter', p.letter,
        'answers', (select coalesce(jsonb_agg(jsonb_build_object(
                        'id', a.id, 'name', a.name, 'aliases', a.aliases, 'hidden', a.hidden,
                        'tier', coalesce((d.tiers -> p.id -> a.id::text ->> 't')::int, a.tier),
                        's', coalesce((d.tiers -> p.id -> a.id::text ->> 's')::numeric, wh_start_share(a.tier))) order by a.id), '[]')
                    from wh_answers a where a.prompt_id = p.id and not a.retired),
        'which', (select coalesce(jsonb_agg(m.word), '[]') from wh_marks m where m.prompt_id = p.id and m.kind = 'which'),
        'not', (select coalesce(jsonb_agg(m.word), '[]') from wh_marks m where m.prompt_id = p.id and m.kind = 'not')
    ) order by array_position(ids.a, p.id)), '[]')
    from ids cross join wh_prompts p left join wh_days d on d.day = p_day
    where p.id = any (ids.a);
$$;

create or replace function public.wh_reject(p_prompt text, p_key text)
returns void
language plpgsql security definer set search_path = public as $$
begin
    insert into wh_marks (prompt_id, kind, word, source)
    select prompt_id, 'not', example, 'review' from wh_unlisted where prompt_id = p_prompt and key = p_key
    on conflict do nothing;
    update wh_unlisted set status = 'rejected' where prompt_id = p_prompt and key = p_key;
end $$;

create or replace function public.wh_accept(
    p_prompt text, p_name text, p_aliases text[], p_keys text[], p_tier smallint,
    p_day date default (now() at time zone 'utc')::date
)
returns integer
language plpgsql security definer set search_path = public as $$
declare
    aid bigint;
    share numeric := wh_start_share(p_tier);
    pts integer := wh_points(p_tier);
    done integer := 0;
    i integer;
    e jsonb;
    r record;
begin
    -- the bank files own their answers: change those there, never here
    if exists (select 1 from wh_answers where prompt_id = p_prompt and name = p_name and source = 'bank') then
        raise exception 'whallion: "%" is a bank answer of %; change it in the bank files', p_name, p_prompt;
    end if;
    if exists (select 1 from wh_answers where prompt_id = p_prompt and name <> p_name and not retired and keys && coalesce(p_keys, '{}')) then
        raise exception 'whallion: one of those keys already belongs to another answer of %', p_prompt;
    end if;
    insert into wh_answers (prompt_id, name, aliases, keys, tier, source)
    values (p_prompt, p_name, coalesce(p_aliases, '{}'), coalesce(p_keys, '{}'), p_tier, 'review')
    on conflict (prompt_id, name) do update set
        aliases = excluded.aliases, keys = excluded.keys, tier = excluded.tier, retired = false
    returning id into aid;
    update wh_unlisted set status = 'accepted' where prompt_id = p_prompt and key = any (p_keys);

    if not exists (select 1 from wh_days where day = p_day and p_prompt = any (prompts)) then
        return 0;
    end if;
    update wh_days set tiers = jsonb_set(tiers, array[p_prompt, aid::text], jsonb_build_object('t', p_tier, 's', share), true)
    where day = p_day and tiers ? p_prompt;

    for r in select id, answers, prompts from wh_dives
             where day = p_day and mode = 'daily' and p_prompt = any (prompts) for update
    loop
        i := array_position(r.prompts, p_prompt) - 1;
        e := r.answers -> i;
        if e is null or e ->> 'kind' <> 'unlisted' or not ((e ->> 'key') = any (p_keys)) then continue; end if;
        e := e || jsonb_build_object('kind', 'answer', 'answer_id', aid, 'name', p_name, 'tier', p_tier,
                                     'points', pts, 'share', share, 'approved', true);
        update wh_dives set
            answers = jsonb_set(answers, array[i::text], e),
            depth = depth + pts,
            rarest = least(coalesce(rarest, share), share),
            version = version + 1
        where id = r.id;
        done := done + 1;
    end loop;
    update wh_answers set n = n + done where id = aid;
    return done;
end $$;

create or replace function public.wh_new_day(p_day date)
returns setof public.wh_days
language plpgsql security definer set search_path = public as $$
declare
    d wh_days%rowtype;
    chosen text[] := '{}';
    kinds text[] := '{}';
    ocean record;
    k record;
    pid text;
    plet text;
    letters text[] := '{}';
    need integer;
    anchor date;
    tbl jsonb := '{}';
begin
    select * into d from wh_days where day = p_day;
    if found then return next d; return; end if;
    perform pg_advisory_xact_lock(hashtext('wh_new_day'));
    select * into d from wh_days where day = p_day;
    if found then return next d; return; end if;

    -- the Ocean prompt: unused first, from the kind with the most unused prompts
    select p.id, p.kind, p.letter into ocean
    from wh_prompts p
    left join (select kind, count(*) as c from wh_prompts
               where use = 'daily' and not retired and last_daily is null and pack in ('general', 'ocean')
               group by kind) u on u.kind = p.kind
    where p.use = 'daily' and not p.retired and p.pack = 'ocean'
    order by p.last_daily asc nulls first, coalesce(u.c, 0) desc, random()
    limit 1;
    if ocean.id is not null then
        chosen := array[ocean.id];
        kinds := array[ocean.kind];
        if ocean.letter is not null then letters := array[ocean.letter]; end if;
    end if;

    -- General Knowledge: the fullest unused kinds, one random prompt each
    need := 7 - coalesce(array_length(chosen, 1), 0);
    for k in
        select kind from wh_prompts
        where use = 'daily' and not retired and pack = 'general' and last_daily is null and kind <> all (kinds)
        group by kind order by count(*) desc, random() limit need
    loop
        -- a letter not used yet today first ("... starting with B" twice is dull)
        select id, letter into pid, plet from wh_prompts
        where use = 'daily' and not retired and pack = 'general' and last_daily is null and kind = k.kind
        order by coalesce(letter = any (letters), false), random() limit 1;
        chosen := chosen || pid;
        kinds := kinds || k.kind;
        if plet is not null then letters := letters || plet; end if;
    end loop;

    -- not enough unused kinds left: the oldest-used prompts of other kinds
    need := 7 - coalesce(array_length(chosen, 1), 0);
    if need > 0 then
        raise warning 'whallion: the Daily pool is running out (% from used prompts on %)', need, p_day;
        for k in
            select x.id, x.kind from (
                select distinct on (kind) id, kind, last_daily from wh_prompts
                where use = 'daily' and not retired and pack = 'general' and kind <> all (kinds) and id <> all (chosen)
                order by kind, last_daily asc nulls first, random()) x
            order by x.last_daily asc nulls first, random() limit need
        loop
            chosen := chosen || k.id;
            kinds := kinds || k.kind;
        end loop;
    end if;
    if coalesce(array_length(chosen, 1), 0) < 7 then
        raise exception 'whallion: fewer than 7 kinds of Daily prompts in the bank';
    end if;

    select array_agg(x order by random()) into chosen from unnest(chosen) x;
    foreach pid in array chosen loop
        tbl := tbl || jsonb_build_object(pid, wh_table(pid));
    end loop;
    update wh_prompts set last_daily = p_day where id = any (chosen);

    select day into anchor from wh_days where number = 1 order by day limit 1;
    insert into wh_days (day, number, prompts, tiers)
    values (p_day, case when anchor is null then 1 else greatest(1, p_day - anchor + 1) end, chosen, tbl)
    returning * into d;
    delete from wh_salt where day < p_day - 1;
    return next d;
end $$;

-- a Daily dive that finishes unflagged adds each of its answers to the counts, once
create or replace function public.wh_count_finished()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
    update wh_answers a set n = a.n + c.k
    from (select (e ->> 'answer_id')::bigint as aid, count(*) as k
          from jsonb_array_elements(new.answers) e
          where e ->> 'kind' = 'answer' and e ->> 'answer_id' is not null
          group by 1) c
    where a.id = c.aid;
    return null;
end $$;

drop trigger if exists wh_dives_count on public.wh_dives;
create trigger wh_dives_count after update of finished_at on public.wh_dives
    for each row when (old.finished_at is null and new.finished_at is not null and new.flagged is null and new.mode = 'daily')
    execute function public.wh_count_finished();

revoke all on function public.wh_count_finished() from public, anon, authenticated;
grant execute on function public.wh_count_finished() to service_role;
