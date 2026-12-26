-- EasyLean: buyers' profiles, subscriptions, daily logs and grocery checks.
--
-- Every row belongs to one person, and row level security shows it to nobody else. Subscriptions can be read
-- by their owner but written only by our server (service_role), after asking Stripe.
--
-- Safe to run on a database that already has the first version's tables (accounts, entries): nothing of
-- theirs is touched. See the README for removing them.

create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null default '',
  created_at timestamptz not null default now(),
  -- The quiz. Metric inside; units is how the person likes to see it.
  units text check (units in ('imperial', 'metric')),
  sex text check (sex in ('female', 'male')),
  age integer,
  height_cm numeric,
  weight_kg numeric,
  goal_weight_kg numeric,
  activity text,
  diet text,
  meals_per_day integer,
  -- What the plan aims for.
  calorie_target numeric,
  protein_target numeric,
  step_target numeric,
  bmr numeric,
  tdee numeric,
  floor_applied boolean,
  -- The plan: its id, first day, and the meals first picked as {"1": {"lunch": "m07"}}.
  app_id text,
  plan_id text,
  plan_made_at timestamptz,
  start_date date,
  plan jsonb not null default '{}' check (pg_column_size(plan) < 40000),
  adjustments jsonb not null default '[]' check (pg_column_size(adjustments) < 20000),
  -- Goes up with every save, so a device can ask for what is new. plan_rev: the last save that changed this row's plan.
  rev bigint not null default 0,
  plan_rev bigint not null default 0
);

create table public.subscriptions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  stripe_customer_id text unique,
  stripe_subscription_id text unique,
  livemode boolean, -- which side of Stripe the ids belong to
  plan_interval text check (plan_interval in ('yearly', 'monthly')),
  status text,
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancels_at timestamptz,
  checkout_session_id text,
  checked_at timestamptz, -- when Stripe was last asked
  plans_month text,
  plans_used integer not null default 0
);

create table public.daily_logs (
  user_id uuid not null references auth.users (id) on delete cascade,
  log_date date not null check (log_date between '2020-01-01' and '2099-12-31'),
  day_index integer check (day_index between 1 and 30), -- empty for days outside the current plan
  meals_eaten jsonb not null default '{}' check (pg_column_size(meals_eaten) < 1000), -- {"lunch": true}
  meal_swaps jsonb not null default '{}' check (pg_column_size(meal_swaps) < 2000), -- {"lunch": {"mealId": "m09", "swapCount": 1}}
  steps numeric,
  steps_done boolean not null default false,
  weight_lb numeric check (weight_lb between 1 and 3000),
  water_bottles integer not null default 0 check (water_bottles between 0 and 4),
  bonus_workout boolean not null default false,
  forgiven boolean not null default false,
  rev bigint not null default 0,
  primary key (user_id, log_date)
);

create table public.grocery_checks (
  user_id uuid not null references auth.users (id) on delete cascade,
  week_index integer not null check (week_index between 0 and 9),
  -- {"eggs|count": true}. An unchecked item stays as false, so other devices hear about it.
  checked_items jsonb not null default '{}' check (pg_column_size(checked_items) < 60000),
  rev bigint not null default 0,
  primary key (user_id, week_index)
);

-- Counts tries at signing in and the like. Server only.
create table if not exists public.attempts (
  key text primary key,
  count integer not null,
  resets_at timestamptz not null
);

-- Whether the caller's sign-in still exists. Supabase's tokens work for up to an hour after a sign-out, and
-- somebody who was signed out by a password reset must not go on reading.
create function public.live_session() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.sessions s
    where s.id = (auth.jwt() ->> 'session_id')::uuid and s.user_id = auth.uid()
  )
$$;

alter table public.profiles enable row level security;
alter table public.subscriptions enable row level security;
alter table public.daily_logs enable row level security;
alter table public.grocery_checks enable row level security;
alter table public.attempts enable row level security;

create policy "own profile" on public.profiles for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own subscription" on public.subscriptions for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "own days" on public.daily_logs for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own groceries" on public.grocery_checks for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy "still signed in" on public.profiles as restrictive for all to authenticated using ((select public.live_session()));
create policy "still signed in" on public.subscriptions as restrictive for all to authenticated using ((select public.live_session()));
create policy "still signed in" on public.daily_logs as restrictive for all to authenticated using ((select public.live_session()));
create policy "still signed in" on public.grocery_checks as restrictive for all to authenticated using ((select public.live_session()));

-- Supabase gives new tables to everyone by default. Take that back, then hand out only what is needed.
revoke all on public.profiles, public.subscriptions, public.daily_logs, public.grocery_checks, public.attempts from public, anon, authenticated;
grant select on public.profiles, public.subscriptions to authenticated;
grant update (units, sex, age, height_cm, weight_kg, goal_weight_kg, activity, diet, meals_per_day, calorie_target,
  protein_target, step_target, bmr, tdee, floor_applied, app_id, plan_id, plan_made_at, start_date, plan, adjustments,
  rev, plan_rev) on public.profiles to authenticated;
grant select, insert, update, delete on public.daily_logs, public.grocery_checks to authenticated;

-- Each new account gets its two rows at once, however it was made.
create function public.add_easylean_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (user_id, email) values (new.id, coalesce(new.email, ''))
  on conflict (user_id) do update set email = excluded.email;
  insert into public.subscriptions (user_id) values (new.id) on conflict (user_id) do nothing;
  return new;
end
$$;
create trigger easylean_user after insert or update of email on auth.users
  for each row execute function public.add_easylean_user();
insert into public.profiles (user_id, email) select id, coalesce(email, '') from auth.users;
insert into public.subscriptions (user_id) select id from auth.users;

/* ---------- For our server only ---------- */

create function public.get_subscription(p_user uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select to_jsonb(s) || jsonb_build_object('email', p.email)
  from public.subscriptions s join public.profiles p using (user_id) where s.user_id = p_user
$$;

create function public.get_subscription_by_customer(p_customer text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select public.get_subscription(s.user_id) from public.subscriptions s where s.stripe_customer_id = p_customer
$$;

-- Changes only the fields that are given. Null when the account is gone.
create function public.save_subscription(p_user uuid, p_fields jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  update public.subscriptions s set
    (stripe_customer_id, stripe_subscription_id, livemode, plan_interval, status, current_period_start,
     current_period_end, cancels_at, checkout_session_id, checked_at) =
    (select r.stripe_customer_id, r.stripe_subscription_id, r.livemode, r.plan_interval, r.status, r.current_period_start,
            r.current_period_end, r.cancels_at, r.checkout_session_id, r.checked_at
       from jsonb_populate_record(s, p_fields) r)
  where s.user_id = p_user;
  return public.get_subscription(p_user);
end
$$;

-- Counts one new plan this month; false when none are left.
create function public.count_plan(p_user uuid, p_month text, p_max integer) returns boolean
language sql security definer set search_path = '' as $$
  with used as (
    update public.subscriptions set
      plans_used = case when plans_month = p_month then plans_used + 1 else 1 end,
      plans_month = p_month
    where user_id = p_user and (plans_month is distinct from p_month or plans_used < p_max)
    returning 1
  )
  select exists (select 1 from used)
$$;

-- Counts one try; false when there have been too many.
create or replace function public.take_attempt(p_key text, p_max integer, p_seconds integer) returns boolean
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  delete from public.attempts where resets_at < now() - interval '1 day';
  insert into public.attempts as t (key, count, resets_at)
  values (p_key, 1, now() + make_interval(secs => p_seconds))
  on conflict (key) do update set
    count = case when t.resets_at <= now() then 1 else t.count + 1 end,
    resets_at = case when t.resets_at <= now() then excluded.resets_at else t.resets_at end
  returning count into n;
  return n <= p_max;
end
$$;

/* ---------- Saving and loading, as the signed-in person ---------- */

-- Saves one device's changes and returns everything that changed since it last asked, both as the small named
-- values of lib/sync.ts. It runs with the caller's own rights, so row level security applies to every line.
create function public.sync_my_data(p_since bigint, p_changes jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  me uuid := auth.uid();
  my public.profiles;
  core jsonb := p_changes -> 'core';
  v_rev bigint;
  r record;
  v_out jsonb := '{}';
  v_part jsonb;
begin
  -- The lock makes one person's devices take turns.
  select * into my from public.profiles where user_id = me for update;
  if not found then return null; end if;
  v_rev := my.rev;

  if p_changes <> '{}'::jsonb then
    v_rev := v_rev + 1;

    if core is not null then
      -- Meals and grocery checks belong to one plan. A new plan starts without the old one's.
      if my.plan_id is distinct from core ->> 'planId' then
        update public.daily_logs set day_index = null, meals_eaten = '{}', meal_swaps = '{}', rev = v_rev
          where user_id = me and day_index is not null;
        delete from public.grocery_checks where user_id = me;
        my.plan := '{}';
        my.adjustments := '[]';
      end if;
      my.plan_id := core ->> 'planId';
      my.start_date := (core #>> '{profile,startDate}')::date;
      update public.profiles set
        app_id = core #>> '{profile,id}',
        plan_id = my.plan_id,
        plan_made_at = (core #>> '{profile,createdAt}')::timestamptz,
        start_date = my.start_date,
        units = core #>> '{profile,units}',
        sex = core #>> '{profile,sex}',
        age = (core #>> '{profile,age}')::integer,
        height_cm = (core #>> '{profile,heightCm}')::numeric,
        weight_kg = (core #>> '{profile,startWeightKg}')::numeric,
        goal_weight_kg = (core #>> '{profile,goalWeightKg}')::numeric,
        activity = core #>> '{profile,activityLevel}',
        diet = core #>> '{profile,dietPreference}',
        meals_per_day = (core #>> '{profile,mealsPerDay}')::integer,
        calorie_target = (core #>> '{targets,calorieTarget}')::numeric,
        protein_target = (core #>> '{targets,proteinFloorG}')::numeric,
        step_target = (core #>> '{targets,stepTarget}')::numeric,
        bmr = (core #>> '{targets,bmr}')::numeric,
        tdee = (core #>> '{targets,tdee}')::numeric,
        floor_applied = (core #>> '{targets,floorApplied}')::boolean,
        plan_rev = v_rev
      where user_id = me;
    end if;

    -- log:<date>:<field>
    for r in
      select split_part(key, ':', 2)::date as day, jsonb_object_agg(split_part(key, ':', 3), value) as f
      from jsonb_each(p_changes) where key like 'log:%' group by 1
    loop
      insert into public.daily_logs (user_id, log_date) values (me, r.day) on conflict do nothing;
      update public.daily_logs set
        steps = case when r.f ? 'steps' then (r.f ->> 'steps')::numeric else steps end,
        steps_done = case when r.f ? 'stepsDone' then coalesce((r.f ->> 'stepsDone')::boolean, false) else steps_done end,
        weight_lb = case when r.f ? 'weightKg' then round((r.f ->> 'weightKg')::numeric / 0.45359237, 8) else weight_lb end,
        water_bottles = case when r.f ? 'water' then coalesce((r.f ->> 'water')::integer, 0) else water_bottles end,
        bonus_workout = case when r.f ? 'workout' then coalesce((r.f ->> 'workout')::boolean, false) else bonus_workout end,
        forgiven = case when r.f ? 'forgiven' then coalesce((r.f ->> 'forgiven')::boolean, false) else forgiven end,
        rev = v_rev
      where user_id = me and log_date = r.day;
    end loop;

    -- meal:<plan>:<day>:<slot>, by day
    for r in
      select split_part(key, ':', 3) as day,
        jsonb_object_agg(slot, value -> 'originalMealId') as picked,
        array_agg(slot) as slots,
        coalesce(jsonb_object_agg(slot, true) filter (where (value ->> 'eaten')::boolean), '{}') as eaten,
        coalesce(jsonb_object_agg(slot, value - 'eaten' - 'originalMealId') filter (
          where value ->> 'mealId' <> value ->> 'originalMealId' or value ->> 'swapCount' <> '0' or value ? 'fastFoodOrderId'), '{}') as swaps
      from (select key, value, split_part(key, ':', 4) as slot from jsonb_each(p_changes)
            where split_part(key, ':', 1) = 'meal' and split_part(key, ':', 2) = my.plan_id) m
      group by 1
    loop
      my.plan := jsonb_set(my.plan, array[r.day], coalesce(my.plan -> r.day, '{}') || r.picked);
      insert into public.daily_logs as d (user_id, log_date, day_index, meals_eaten, meal_swaps, rev)
      values (me, my.start_date + r.day::integer - 1, r.day::integer, r.eaten, r.swaps, v_rev)
      on conflict (user_id, log_date) do update set
        day_index = excluded.day_index,
        meals_eaten = (d.meals_eaten - r.slots) || excluded.meals_eaten,
        meal_swaps = (d.meal_swaps - r.slots) || excluded.meal_swaps,
        rev = v_rev;
    end loop;

    -- grocery:<plan>:<week>:<item>
    for r in
      select split_part(key, ':', 3)::integer as week,
        jsonb_object_agg(substr(key, length('grocery:' || my.plan_id) + 4), value = 'true'::jsonb) as items
      from jsonb_each(p_changes)
      where split_part(key, ':', 1) = 'grocery' and split_part(key, ':', 2) = my.plan_id group by 1
    loop
      insert into public.grocery_checks as g (user_id, week_index, checked_items, rev) values (me, r.week, r.items, v_rev)
      on conflict (user_id, week_index) do update set checked_items = g.checked_items || excluded.checked_items, rev = v_rev;
    end loop;

    -- adjust:<plan>
    if p_changes ? ('adjust:' || my.plan_id) then
      my.adjustments := coalesce(nullif(p_changes -> ('adjust:' || my.plan_id), 'null'::jsonb), '[]');
      my.plan_rev := v_rev;
    end if;
    update public.profiles set rev = v_rev, plan = my.plan, adjustments = my.adjustments, plan_rev = greatest(plan_rev, my.plan_rev)
      where user_id = me;
  end if;

  select * into my from public.profiles where user_id = me;
  if my.plan_id is not null and my.plan_rev > p_since then
    v_out := jsonb_build_object(
      'core', jsonb_build_object(
        'planId', my.plan_id,
        'profile', jsonb_build_object(
          'id', my.app_id, 'units', my.units, 'sex', my.sex, 'age', my.age, 'heightCm', my.height_cm,
          'startWeightKg', my.weight_kg, 'goalWeightKg', my.goal_weight_kg, 'activityLevel', my.activity,
          'dietPreference', my.diet, 'mealsPerDay', my.meals_per_day, 'startDate', my.start_date,
          'createdAt', to_char(my.plan_made_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
        'targets', jsonb_build_object(
          'bmr', my.bmr, 'tdee', my.tdee, 'calorieTarget', my.calorie_target, 'proteinFloorG', my.protein_target,
          'stepTarget', my.step_target, 'floorApplied', my.floor_applied)),
      'adjust:' || my.plan_id, nullif(my.adjustments, '[]'::jsonb));
  end if;

  select jsonb_object_agg('log:' || d.log_date || ':' || f.name, f.value) into v_part
  from public.daily_logs d, lateral (values
    ('steps', to_jsonb(d.steps)),
    ('stepsDone', to_jsonb(nullif(d.steps_done, false))),
    ('weightKg', to_jsonb(round(d.weight_lb * 0.45359237, 6))),
    ('water', to_jsonb(nullif(d.water_bottles, 0))),
    ('workout', to_jsonb(nullif(d.bonus_workout, false))),
    ('forgiven', to_jsonb(nullif(d.forgiven, false)))) as f (name, value)
  where d.user_id = me and d.rev > p_since and (f.value is not null or p_since > 0);
  v_out := v_out || coalesce(v_part, '{}');

  select jsonb_object_agg('meal:' || my.plan_id || ':' || d.day_index || ':' || m.key,
      jsonb_build_object('mealId', m.value, 'originalMealId', m.value, 'swapCount', 0, 'eaten', d.meals_eaten ? m.key)
      || coalesce(d.meal_swaps -> m.key, '{}')) into v_part
  from public.daily_logs d, lateral jsonb_each(my.plan -> d.day_index::text) m
  where d.user_id = me and d.day_index is not null and d.rev > p_since;
  v_out := v_out || coalesce(v_part, '{}');

  select jsonb_object_agg('grocery:' || my.plan_id || ':' || g.week_index || ':' || i.key, nullif(i.value, 'false'::jsonb)) into v_part
  from public.grocery_checks g, lateral jsonb_each(g.checked_items) i
  where g.user_id = me and g.rev > p_since;

  return jsonb_build_object('rev', v_rev, 'entries', v_out || coalesce(v_part, '{}'));
end
$$;

revoke execute on function
  public.live_session(), public.add_easylean_user(), public.get_subscription(uuid), public.get_subscription_by_customer(text),
  public.save_subscription(uuid, jsonb), public.count_plan(uuid, text, integer), public.take_attempt(text, integer, integer),
  public.sync_my_data(bigint, jsonb)
  from public, anon, authenticated;
grant execute on function
  public.get_subscription(uuid), public.get_subscription_by_customer(text), public.save_subscription(uuid, jsonb),
  public.count_plan(uuid, text, integer), public.take_attempt(text, integer, integer)
  to service_role;
grant execute on function public.live_session(), public.sync_my_data(bigint, jsonb) to authenticated;
