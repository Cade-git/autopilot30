-- Recipes and reminder settings join the rest of the sync, and the latest edit wins between devices.
-- Apply after 007_app_reviews. Only adds things and can be run twice: sync_my_data stays for the app version from before this.

alter table public.custom_recipes
  add column if not exists portion_multiplier numeric not null default 1 check (portion_multiplier in (0.75, 1, 1.25, 1.5)),
  add column if not exists rev bigint not null default 0;
alter table public.notification_preferences add column if not exists rev bigint not null default 0;

-- A full day of logged foods, or a long recipe, must never block the rest of the sync.
alter table public.daily_logs drop constraint if exists daily_logs_extra_foods_check;
alter table public.daily_logs add constraint daily_logs_extra_foods_check check (pg_column_size(extra_foods) < 40000);
alter table public.custom_recipes drop constraint if exists custom_recipes_steps_check;
alter table public.custom_recipes add constraint custom_recipes_steps_check check (pg_column_size(steps) < 20000);

-- When each value was last edited, in milliseconds. Keys are those of lib/sync.ts. "gone" also remembers deleted recipes.
create table if not exists public.entry_times (
  user_id uuid not null references auth.users (id) on delete cascade,
  key text not null check (length(key) <= 300),
  edited_at bigint not null,
  rev bigint not null,
  gone boolean not null default false,
  primary key (user_id, key)
);
alter table public.entry_times enable row level security;
drop policy if exists "own entry times" on public.entry_times;
drop policy if exists "still signed in" on public.entry_times;
create policy "own entry times" on public.entry_times for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "still signed in" on public.entry_times as restrictive for all to authenticated
  using ((select public.live_session()));
revoke all on public.entry_times from public, anon, authenticated;
grant select, insert, update, delete on public.entry_times to authenticated;

-- What was saved before this counts as new, so every device picks it up on its next sync.
update public.profiles p set rev = rev + 1
  where exists (select 1 from public.custom_recipes c where c.user_id = p.user_id and c.rev = 0)
     or exists (select 1 from public.notification_preferences n where n.user_id = p.user_id and n.rev = 0);
update public.custom_recipes c set rev = p.rev from public.profiles p where p.user_id = c.user_id and c.rev = 0;
update public.notification_preferences n set rev = p.rev from public.profiles p where p.user_id = n.user_id and n.rev = 0;

create or replace function public.sync_my_data_v2(p_since bigint, p_changes jsonb, p_times jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  me uuid := auth.uid();
  my public.profiles;
  core jsonb;
  v_now bigint := floor(extract(epoch from clock_timestamp()) * 1000);
  v_old text[];
  v_rev bigint;
  r record;
  v_out jsonb := '{}';
  v_part jsonb;
  v_profile jsonb;
begin
  -- The lock makes one person's devices take turns.
  select * into my from public.profiles where user_id = me for update;
  if not found then return null; end if;
  v_rev := my.rev;

  -- The latest edit wins. A change made before the one already saved is dropped, and the device gets a full copy
  -- back so it takes over the newer value. A device whose clock runs ahead cannot claim to be from the future.
  select coalesce(array_agg(t.key), '{}') into v_old
  from public.entry_times t
  where t.user_id = me and p_changes ? t.key and t.edited_at > least(coalesce((p_times ->> t.key)::bigint, v_now), v_now);
  if cardinality(v_old) > 0 then
    p_changes := p_changes - v_old;
    p_since := 0;
  end if;
  core := p_changes -> 'core';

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
        pace = nullif(core #>> '{profile,pace}', ''),
        daily_step_target = case when core #>> '{profile,dailyStepTarget}' is null then null else (core #>> '{profile,dailyStepTarget}')::numeric end,
        calorie_target = (core #>> '{targets,calorieTarget}')::numeric,
        protein_target = (core #>> '{targets,proteinFloorG}')::numeric,
        step_target = (core #>> '{targets,stepTarget}')::numeric,
        bmr = (core #>> '{targets,bmr}')::numeric,
        tdee = (core #>> '{targets,tdee}')::numeric,
        floor_applied = (core #>> '{targets,floorApplied}')::boolean,
        plan_rev = v_rev
      where user_id = me;
    end if;

    delete from public.entry_times
      where user_id = me and split_part(key, ':', 1) in ('meal', 'grocery', 'adjust') and split_part(key, ':', 2) is distinct from my.plan_id;
    insert into public.entry_times as t (user_id, key, edited_at, rev, gone)
    select me, c.key, least(coalesce((p_times ->> c.key)::bigint, v_now), v_now), v_rev, c.value = 'null'::jsonb
    from jsonb_each(p_changes) c
    where split_part(c.key, ':', 1) not in ('meal', 'grocery', 'adjust') or split_part(c.key, ':', 2) = my.plan_id
    on conflict (user_id, key) do update set edited_at = excluded.edited_at, rev = excluded.rev, gone = excluded.gone;

    -- recipe:<id>
    delete from public.custom_recipes
      where user_id = me and p_changes -> ('recipe:' || id) = 'null'::jsonb;
    insert into public.custom_recipes as c (id, user_id, title, slot, servings, prep_minutes, calories, protein_g, carbs, fat, fiber,
      ingredients, steps, source, portion_multiplier, created_at, updated_at, rev)
    select substr(e.key, 8), me, v ->> 'title', v ->> 'slot', (v ->> 'servings')::numeric, (v ->> 'prepMinutes')::integer,
      (v ->> 'calories')::numeric, (v ->> 'proteinG')::numeric, (v ->> 'carbs')::numeric, (v ->> 'fat')::numeric, (v ->> 'fiber')::numeric,
      v -> 'ingredients', v -> 'steps', v ->> 'source', (v ->> 'portionMultiplier')::numeric,
      (v ->> 'createdAt')::timestamptz, (v ->> 'updatedAt')::timestamptz, v_rev
    from jsonb_each(p_changes) e (key, v) where e.key like 'recipe:%' and e.v <> 'null'::jsonb
    on conflict (id) do update set
      title = excluded.title, slot = excluded.slot, servings = excluded.servings, prep_minutes = excluded.prep_minutes,
      calories = excluded.calories, protein_g = excluded.protein_g, carbs = excluded.carbs, fat = excluded.fat, fiber = excluded.fiber,
      ingredients = excluded.ingredients, steps = excluded.steps, source = excluded.source,
      portion_multiplier = excluded.portion_multiplier, created_at = excluded.created_at, updated_at = excluded.updated_at, rev = excluded.rev;

    -- reminders: the same row the notification job reads
    if jsonb_typeof(p_changes -> 'reminders') = 'object' then
      insert into public.notification_preferences as n (user_id, timezone, enabled, morning_summary, morning_time, meal_reminders,
        breakfast_time, lunch_time, dinner_time, afternoon_checkin, afternoon_time, evening_nudge, evening_time, weekly_grocery,
        weekly_grocery_time, hydration_nudge, hydration_time, updated_at, rev)
      select me, x.timezone, x.enabled, x."morningSummary", x."morningTime", x."mealReminders", x."breakfastTime", x."lunchTime",
        x."dinnerTime", x."afternoonCheckin", x."afternoonTime", x."eveningNudge", x."eveningTime", x."weeklyGrocery",
        x."weeklyGroceryTime", coalesce(x."hydrationNudge", false), coalesce(x."hydrationTime", '15:00'), now(), v_rev
      from jsonb_to_record(p_changes -> 'reminders') as x (timezone text, enabled boolean, "morningSummary" boolean, "morningTime" text,
        "mealReminders" boolean, "breakfastTime" text, "lunchTime" text, "dinnerTime" text, "afternoonCheckin" boolean,
        "afternoonTime" text, "eveningNudge" boolean, "eveningTime" text, "weeklyGrocery" boolean, "weeklyGroceryTime" text,
        "hydrationNudge" boolean, "hydrationTime" text)
      on conflict (user_id) do update set
        timezone = excluded.timezone, enabled = excluded.enabled, morning_summary = excluded.morning_summary,
        morning_time = excluded.morning_time, meal_reminders = excluded.meal_reminders, breakfast_time = excluded.breakfast_time,
        lunch_time = excluded.lunch_time, dinner_time = excluded.dinner_time, afternoon_checkin = excluded.afternoon_checkin,
        afternoon_time = excluded.afternoon_time, evening_nudge = excluded.evening_nudge, evening_time = excluded.evening_time,
        weekly_grocery = excluded.weekly_grocery, weekly_grocery_time = excluded.weekly_grocery_time,
        hydration_nudge = excluded.hydration_nudge, hydration_time = excluded.hydration_time,
        updated_at = excluded.updated_at, rev = excluded.rev;
    end if;

    -- favorites: hearted meal IDs, kept across new 30-day plans
    if p_changes ? 'cycleNumber' then
      my.cycle_number := greatest(1, coalesce((p_changes ->> 'cycleNumber')::integer, 1));
    end if;
    if coalesce(p_changes ->> 'cycleStartDate', '') <> '' then
      my.cycle_start_date := (p_changes ->> 'cycleStartDate')::date;
    end if;
    if p_changes ? 'favorites' then
      my.favorites := coalesce(nullif(p_changes -> 'favorites', 'null'::jsonb), '[]'::jsonb);
    end if;
    if p_changes ? 'foodDislikes' then
      my.food_dislikes := coalesce(nullif(p_changes -> 'foodDislikes', 'null'::jsonb), '[]'::jsonb);
    end if;
    if p_changes ? 'foodLikes' then
      my.food_likes := coalesce(nullif(p_changes -> 'foodLikes', 'null'::jsonb), '[]'::jsonb);
    end if;
    if p_changes ? 'waterTargetOz' then
      my.water_target_oz := case
        when p_changes -> 'waterTargetOz' = 'null'::jsonb then null
        else least(120, greatest(64, coalesce((p_changes ->> 'waterTargetOz')::integer, 64)))
      end;
    end if;
    if p_changes ? 'waterUnit' then
      my.water_unit := case when p_changes ->> 'waterUnit' in ('oz', 'cups') then p_changes ->> 'waterUnit' else 'oz' end;
    end if;
    if p_changes ? 'workoutMode' then
      my.workout_mode := case when p_changes ->> 'workoutMode' in ('home', 'dumbbells', 'gym', 'quick10') then p_changes ->> 'workoutMode' else 'home' end;
    end if;
    if p_changes ? 'workoutLogs' then
      my.workout_logs := coalesce(nullif(p_changes -> 'workoutLogs', 'null'::jsonb), '[]'::jsonb);
    end if;
    if p_changes ? 'reviewPromptShownAt' then
      my.review_prompt_shown_at := case
        when p_changes -> 'reviewPromptShownAt' = 'null'::jsonb or p_changes ->> 'reviewPromptShownAt' is null then null
        else (p_changes ->> 'reviewPromptShownAt')::timestamptz
      end;
    end if;
    if p_changes ? 'reviewPromptDismissCount' then
      my.review_prompt_dismiss_count := least(100, greatest(0, coalesce((p_changes ->> 'reviewPromptDismissCount')::integer, 0)));
    end if;
    if p_changes ? 'reviewPromptLastDismissedAt' then
      my.review_prompt_last_dismissed_at := case
        when p_changes -> 'reviewPromptLastDismissedAt' = 'null'::jsonb or p_changes ->> 'reviewPromptLastDismissedAt' is null then null
        else (p_changes ->> 'reviewPromptLastDismissedAt')::timestamptz
      end;
    end if;
    if p_changes ? 'reviewSubmittedAt' then
      my.review_submitted_at := case
        when p_changes -> 'reviewSubmittedAt' = 'null'::jsonb or p_changes ->> 'reviewSubmittedAt' is null then null
        else (p_changes ->> 'reviewSubmittedAt')::timestamptz
      end;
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
        water_bottles = case
          when r.f ? 'waterOz' then least(4, greatest(0, round(coalesce((r.f ->> 'waterOz')::numeric, 0) / 16.0)))
          when r.f ? 'water' then coalesce((r.f ->> 'water')::integer, 0)
          else water_bottles
        end,
        water_oz = case
          when r.f ? 'waterOz' then least(400, greatest(0, coalesce((r.f ->> 'waterOz')::integer, 0)))
          when r.f ? 'water' then coalesce((r.f ->> 'water')::integer, 0) * 16
          else water_oz
        end,
        water_adds = case when r.f ? 'waterAdds' then coalesce(nullif(r.f -> 'waterAdds', 'null'::jsonb), '[]'::jsonb) else water_adds end,
        bonus_workout = case when r.f ? 'workout' then coalesce((r.f ->> 'workout')::boolean, false) else bonus_workout end,
        forgiven = case when r.f ? 'forgiven' then coalesce((r.f ->> 'forgiven')::boolean, false) else forgiven end,
        extra_foods = case when r.f ? 'extraFoods' then coalesce(nullif(r.f -> 'extraFoods', 'null'::jsonb), '[]'::jsonb) else extra_foods end,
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
    update public.profiles set
      rev = v_rev, plan = my.plan, adjustments = my.adjustments, favorites = my.favorites,
      food_dislikes = my.food_dislikes, food_likes = my.food_likes,
      cycle_number = coalesce(my.cycle_number, 1), cycle_start_date = my.cycle_start_date,
      water_target_oz = my.water_target_oz, water_unit = coalesce(my.water_unit, 'oz'),
      workout_mode = coalesce(my.workout_mode, 'home'), workout_logs = coalesce(my.workout_logs, '[]'::jsonb),
      review_prompt_shown_at = my.review_prompt_shown_at,
      review_prompt_dismiss_count = coalesce(my.review_prompt_dismiss_count, 0),
      review_prompt_last_dismissed_at = my.review_prompt_last_dismissed_at,
      review_submitted_at = my.review_submitted_at,
      plan_rev = greatest(plan_rev, my.plan_rev)
      where user_id = me;
  end if;

  select * into my from public.profiles where user_id = me;
  if my.plan_id is not null and my.plan_rev > p_since then
    v_profile := jsonb_build_object(
      'id', my.app_id, 'units', my.units, 'sex', my.sex, 'age', my.age, 'heightCm', my.height_cm,
      'startWeightKg', my.weight_kg, 'goalWeightKg', my.goal_weight_kg, 'activityLevel', my.activity,
      'dietPreference', my.diet, 'mealsPerDay', my.meals_per_day, 'startDate', my.start_date,
      'createdAt', to_char(my.plan_made_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'));
    if my.pace is not null then
      v_profile := v_profile || jsonb_build_object('pace', my.pace);
    end if;
    if my.daily_step_target is not null then
      v_profile := v_profile || jsonb_build_object('dailyStepTarget', my.daily_step_target);
    end if;
    v_out := jsonb_build_object(
      'core', jsonb_build_object(
        'planId', my.plan_id,
        'profile', v_profile,
        'targets', jsonb_build_object(
          'bmr', my.bmr, 'tdee', my.tdee, 'calorieTarget', my.calorie_target, 'proteinFloorG', my.protein_target,
          'stepTarget', my.step_target, 'floorApplied', my.floor_applied)),
      'adjust:' || my.plan_id, nullif(my.adjustments, '[]'::jsonb));
  end if;

  if my.rev > p_since then
    v_out := v_out || jsonb_build_object(
      'favorites', coalesce(my.favorites, '[]'::jsonb),
      'foodDislikes', coalesce(my.food_dislikes, '[]'::jsonb),
      'foodLikes', coalesce(my.food_likes, '[]'::jsonb),
      'cycleNumber', coalesce(my.cycle_number, 1),
      'cycleStartDate', coalesce(to_char(coalesce(my.cycle_start_date, my.start_date), 'YYYY-MM-DD'), ''),
      'waterTargetOz', my.water_target_oz,
      'waterUnit', coalesce(my.water_unit, 'oz'),
      'workoutMode', coalesce(my.workout_mode, 'home'),
      'workoutLogs', coalesce(my.workout_logs, '[]'::jsonb),
      'reviewPromptShownAt', case when my.review_prompt_shown_at is null then null else to_char(my.review_prompt_shown_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') end,
      'reviewPromptDismissCount', coalesce(my.review_prompt_dismiss_count, 0),
      'reviewPromptLastDismissedAt', case when my.review_prompt_last_dismissed_at is null then null else to_char(my.review_prompt_last_dismissed_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') end,
      'reviewSubmittedAt', case when my.review_submitted_at is null then null else to_char(my.review_submitted_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') end);
  end if;

  select jsonb_object_agg('log:' || d.log_date || ':' || f.name, f.value) into v_part
  from public.daily_logs d, lateral (values
    ('steps', to_jsonb(d.steps)),
    ('stepsDone', to_jsonb(nullif(d.steps_done, false))),
    ('weightKg', to_jsonb(round(d.weight_lb * 0.45359237, 6))),
    ('water', to_jsonb(nullif(d.water_bottles, 0))),
    ('waterOz', to_jsonb(nullif(coalesce(d.water_oz, d.water_bottles * 16), 0))),
    ('waterAdds', nullif(d.water_adds, '[]'::jsonb)),
    ('workout', to_jsonb(nullif(d.bonus_workout, false))),
    ('forgiven', to_jsonb(nullif(d.forgiven, false))),
    ('extraFoods', nullif(d.extra_foods, '[]'::jsonb))) as f (name, value)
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

  v_out := v_out || coalesce(v_part, '{}');

  select jsonb_object_agg('recipe:' || c.id, jsonb_build_object(
      'id', c.id, 'title', c.title, 'slot', c.slot, 'servings', c.servings, 'prepMinutes', c.prep_minutes, 'calories', c.calories,
      'proteinG', c.protein_g, 'carbs', c.carbs, 'fat', c.fat, 'fiber', c.fiber, 'ingredients', c.ingredients, 'steps', c.steps,
      'source', c.source, 'portionMultiplier', c.portion_multiplier,
      'createdAt', to_char(c.created_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
      'updatedAt', to_char(c.updated_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))) into v_part
  from public.custom_recipes c where c.user_id = me and c.rev > p_since;
  v_out := v_out || coalesce(v_part, '{}');

  select jsonb_build_object('reminders', jsonb_build_object(
      'timezone', n.timezone, 'enabled', n.enabled, 'morningSummary', n.morning_summary, 'morningTime', n.morning_time,
      'mealReminders', n.meal_reminders, 'breakfastTime', n.breakfast_time, 'lunchTime', n.lunch_time, 'dinnerTime', n.dinner_time,
      'afternoonCheckin', n.afternoon_checkin, 'afternoonTime', n.afternoon_time, 'eveningNudge', n.evening_nudge,
      'eveningTime', n.evening_time, 'weeklyGrocery', n.weekly_grocery, 'weeklyGroceryTime', n.weekly_grocery_time,
      'hydrationNudge', n.hydration_nudge, 'hydrationTime', n.hydration_time)) into v_part
  from public.notification_preferences n where n.user_id = me and n.rev > p_since;
  v_out := v_out || coalesce(v_part, '{}');

  -- Things that were removed: deleted recipes, and dropped changes to something that is no longer there.
  select jsonb_object_agg(t.key, null) into v_part
  from public.entry_times t
  where t.user_id = me and t.gone and not v_out ? t.key and (t.key = any (v_old) or (t.key like 'recipe:%' and t.rev > p_since));

  return jsonb_build_object('rev', v_rev, 'clock', v_now, 'entries', v_out || coalesce(v_part, '{}'));
end
$$;

revoke all on function public.sync_my_data_v2(bigint, jsonb, jsonb) from public, anon;
grant execute on function public.sync_my_data_v2(bigint, jsonb, jsonb) to authenticated;
