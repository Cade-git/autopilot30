-- Recipe import from websites, photos, and videos, and planning from saved recipes: new recipe columns, plan setting, usage log, daily caps, and the private upload bucket.
-- Apply after 093_consent_events.sql, before the app version that uses it. Safe to run twice.

-- 1. Where a recipe came from.
alter table public.custom_recipes add column if not exists source_url text;
alter table public.custom_recipes add column if not exists creator_handle text;
alter table public.custom_recipes drop constraint if exists custom_recipes_source_check;
alter table public.custom_recipes add constraint custom_recipes_source_check
  check (source in ('photo', 'paste', 'manual', 'video', 'link', 'website'));
alter table public.custom_recipes drop constraint if exists custom_recipes_source_url_check;
alter table public.custom_recipes add constraint custom_recipes_source_url_check
  check (source_url is null or (length(source_url) <= 500 and source_url like 'https://%'));
alter table public.custom_recipes drop constraint if exists custom_recipes_creator_handle_check;
alter table public.custom_recipes add constraint custom_recipes_creator_handle_check
  check (creator_handle is null or length(creator_handle) <= 41);

alter table public.custom_recipes add column if not exists site_name text;
alter table public.custom_recipes drop constraint if exists custom_recipes_site_name_check;
alter table public.custom_recipes add constraint custom_recipes_site_name_check
  check (site_name is null or length(site_name) <= 60);
-- On the plan every week.
alter table public.custom_recipes add column if not exists pinned boolean not null default false;

-- How much of the plan comes from a person's own recipes. No row means they have not chosen.
create table if not exists public.recipe_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  plan_mode text not null check (plan_mode in ('off', 'mix', 'only')),
  updated_at timestamptz not null default now()
);
alter table public.recipe_settings enable row level security;
drop policy if exists "own recipe settings" on public.recipe_settings;
create policy "own recipe settings" on public.recipe_settings for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "still signed in" on public.recipe_settings;
create policy "still signed in" on public.recipe_settings as restrictive for all to authenticated using ((select public.live_session()));
revoke all on public.recipe_settings from public, anon, authenticated;
grant select, insert, update, delete on public.recipe_settings to authenticated;
grant all on public.recipe_settings to service_role;

-- 2. One row per import. Never holds the photo, video, caption, or link.
create or replace function public.recipe_ai_day(p_at timestamptz default now()) returns date
language sql stable set search_path = '' as $$
  select (p_at at time zone 'America/Chicago')::date;
$$;

create table if not exists public.recipe_ai_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('photo', 'video')),
  provider text,
  model text,
  status text not null check (status in ('ok', 'error', 'blocked')),
  input_tokens integer,
  output_tokens integer,
  est_cost_usd numeric,
  duration_ms integer,
  created_at timestamptz not null default now(),
  day date not null default public.recipe_ai_day()
);
create index if not exists recipe_ai_usage_user_day_idx on public.recipe_ai_usage (user_id, kind, day);
create index if not exists recipe_ai_usage_day_idx on public.recipe_ai_usage (day, kind) where status = 'ok';

alter table public.recipe_ai_usage enable row level security;
drop policy if exists "own recipe ai usage select" on public.recipe_ai_usage;
create policy "own recipe ai usage select" on public.recipe_ai_usage for select to authenticated
  using ((select auth.uid()) = user_id);
revoke all on public.recipe_ai_usage from public, anon, authenticated;
grant select on public.recipe_ai_usage to authenticated;
grant select, insert, update, delete on public.recipe_ai_usage to service_role;

-- 3. Caps. A place is taken before the provider is called and counts from then on ('ok'). finish_recipe_ai_usage
-- gives it back by marking the row 'error'. The lock makes requests of one kind take turns, so two at once can't
-- both take the last place.
create or replace function public.consume_recipe_ai_quota(p_user uuid, p_kind text, p_user_limit int, p_global_limit int)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_day date := public.recipe_ai_day();
  v_used int;
  v_tries int;
  v_all int;
  v_reason text;
  v_id uuid;
begin
  if p_kind not in ('photo', 'video') then raise exception 'unknown kind'; end if;
  perform pg_advisory_xact_lock(hashtext('recipe_ai_quota:' || p_kind));

  select count(*) filter (where status = 'ok'), count(*) filter (where status <> 'blocked')
    into v_used, v_tries
    from public.recipe_ai_usage where user_id = p_user and kind = p_kind and day = v_day;
  select count(*) into v_all from public.recipe_ai_usage where kind = p_kind and day = v_day and status = 'ok';

  if v_used >= p_user_limit then v_reason := 'user';
  elsif v_all >= p_global_limit then v_reason := 'global';
  -- Refunded tries can still cost money at the provider, so they are not endless.
  elsif v_tries >= p_user_limit * 3 then v_reason := 'tries';
  end if;

  if v_reason is not null then
    -- One row a day is enough to see who hit a cap, and keeps repeated tries from filling the table.
    insert into public.recipe_ai_usage (user_id, kind, status)
      select p_user, p_kind, 'blocked'
      where not exists (select 1 from public.recipe_ai_usage
        where user_id = p_user and kind = p_kind and day = v_day and status = 'blocked');
    return jsonb_build_object('allowed', false, 'reason', v_reason, 'remaining', greatest(p_user_limit - v_used, 0));
  end if;

  insert into public.recipe_ai_usage (user_id, kind, status) values (p_user, p_kind, 'ok') returning id into v_id;
  return jsonb_build_object('allowed', true, 'id', v_id, 'remaining', p_user_limit - v_used - 1);
end $$;

create or replace function public.finish_recipe_ai_usage(
  p_id uuid, p_status text, p_provider text, p_model text,
  p_input_tokens int, p_output_tokens int, p_cost numeric, p_duration_ms int
) returns boolean language sql security definer set search_path = '' as $$
  with done as (
    update public.recipe_ai_usage
      set status = p_status, provider = p_provider, model = p_model, input_tokens = p_input_tokens,
          output_tokens = p_output_tokens, est_cost_usd = p_cost, duration_ms = p_duration_ms
      where id = p_id and p_status in ('ok', 'error') returning 1
  ) select exists (select 1 from done);
$$;

-- What the import screen shows before anyone starts: today's counts for one person and for everyone.
create or replace function public.recipe_ai_usage_today(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'photo', count(*) filter (where kind = 'photo' and user_id = p_user),
    'video', count(*) filter (where kind = 'video' and user_id = p_user),
    'photo_all', count(*) filter (where kind = 'photo'),
    'video_all', count(*) filter (where kind = 'video'))
  from public.recipe_ai_usage where day = public.recipe_ai_day() and status = 'ok';
$$;

revoke all on function public.consume_recipe_ai_quota(uuid, text, int, int) from public, anon, authenticated;
revoke all on function public.finish_recipe_ai_usage(uuid, text, text, text, int, int, numeric, int) from public, anon, authenticated;
revoke all on function public.recipe_ai_usage_today(uuid) from public, anon, authenticated;
grant execute on function public.consume_recipe_ai_quota(uuid, text, int, int) to service_role;
grant execute on function public.finish_recipe_ai_usage(uuid, text, text, text, int, int, numeric, int) to service_role;
grant execute on function public.recipe_ai_usage_today(uuid) to service_role;

-- 4. Private bucket for uploaded videos. Files are deleted right after they are read; a daily job removes leftovers.
-- Skipped where there is no Storage (the test database). Keep file_size_limit in step with RECIPE_VIDEO_MAX_MB.
do $$
begin
  if to_regclass('storage.buckets') is null or to_regclass('storage.objects') is null then return; end if;
  execute $sql$
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('recipe-imports', 'recipe-imports', false, 104857600, array['video/mp4', 'video/quicktime', 'video/webm'])
    on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types
  $sql$;
  execute 'drop policy if exists "own recipe import upload" on storage.objects';
  -- Write only, into the person's own folder. There is no read policy on purpose.
  execute $sql$
    create policy "own recipe import upload" on storage.objects for insert to authenticated
      with check (bucket_id = 'recipe-imports' and split_part(name, '/', 1) = (select auth.uid())::text)
  $sql$;
end $$;
