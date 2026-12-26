-- Custom recipes, Web Push subscriptions, notification preferences, and send dedup.
-- Apply after 003_food_preferences.sql. Existing tables and policies are left untouched.

create table if not exists public.custom_recipes (
  id text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null,
  slot text not null check (slot in ('breakfast', 'lunch', 'dinner', 'snack')),
  servings numeric not null default 1,
  prep_minutes integer not null default 20,
  calories numeric not null,
  protein_g numeric not null,
  carbs numeric not null,
  fat numeric not null,
  fiber numeric not null default 0,
  ingredients jsonb not null default '[]'::jsonb check (pg_column_size(ingredients) < 12000),
  steps jsonb not null default '[]'::jsonb check (pg_column_size(steps) < 8000),
  source text not null default 'manual' check (source in ('photo', 'paste', 'manual')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.notification_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  timezone text not null default 'UTC',
  enabled boolean not null default true,
  morning_summary boolean not null default true,
  morning_time text not null default '07:30',
  meal_reminders boolean not null default true,
  breakfast_time text not null default '08:00',
  lunch_time text not null default '12:30',
  dinner_time text not null default '18:30',
  afternoon_checkin boolean not null default true,
  afternoon_time text not null default '15:00',
  evening_nudge boolean not null default true,
  evening_time text not null default '20:00',
  weekly_grocery boolean not null default true,
  weekly_grocery_time text not null default '10:00',
  updated_at timestamptz not null default now()
);

-- Server-only send log. RLS is on and there are no client policies.
create table if not exists public.notification_sends (
  user_id uuid not null references auth.users (id) on delete cascade,
  slot text not null,
  local_date date not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, slot, local_date)
);

alter table public.custom_recipes enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.notification_sends enable row level security;

drop policy if exists "own custom recipes select" on public.custom_recipes;
drop policy if exists "own custom recipes insert" on public.custom_recipes;
drop policy if exists "own custom recipes update" on public.custom_recipes;
drop policy if exists "own custom recipes delete" on public.custom_recipes;
create policy "own custom recipes select" on public.custom_recipes for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "own custom recipes insert" on public.custom_recipes for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "own custom recipes update" on public.custom_recipes for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own custom recipes delete" on public.custom_recipes for delete to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "own push subscriptions select" on public.push_subscriptions;
drop policy if exists "own push subscriptions insert" on public.push_subscriptions;
drop policy if exists "own push subscriptions update" on public.push_subscriptions;
drop policy if exists "own push subscriptions delete" on public.push_subscriptions;
create policy "own push subscriptions select" on public.push_subscriptions for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "own push subscriptions insert" on public.push_subscriptions for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "own push subscriptions update" on public.push_subscriptions for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own push subscriptions delete" on public.push_subscriptions for delete to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "own notification preferences select" on public.notification_preferences;
drop policy if exists "own notification preferences insert" on public.notification_preferences;
drop policy if exists "own notification preferences update" on public.notification_preferences;
drop policy if exists "own notification preferences delete" on public.notification_preferences;
create policy "own notification preferences select" on public.notification_preferences for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "own notification preferences insert" on public.notification_preferences for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "own notification preferences update" on public.notification_preferences for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own notification preferences delete" on public.notification_preferences for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.custom_recipes, public.push_subscriptions, public.notification_preferences, public.notification_sends
  from public, anon, authenticated;
grant select, insert, update, delete on public.custom_recipes, public.push_subscriptions, public.notification_preferences to authenticated;

-- Optional 15-minute schedule (Vercel Hobby only allows a daily cron in vercel.json).
-- Enable pg_cron and pg_net in the Supabase dashboard, then run a statement like:
--
--   select cron.schedule(
--     'easylean-notifications',
--     '*/15 * * * *',
--     $$
--     select net.http_post(
--       url := 'https://easylean.app/api/cron/notifications',
--       headers := jsonb_build_object(
--         'Content-Type', 'application/json',
--         'Authorization', 'Bearer ' || current_setting('app.cron_secret', true)
--       ),
--       body := '{}'::jsonb
--     );
--     $$
--   );
--
-- Store CRON_SECRET in the database setting or vault; never hardcode the secret in SQL.
