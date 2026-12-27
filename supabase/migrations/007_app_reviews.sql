-- In-app review prompt: stored reviews and the per-account prompt schedule.
-- Apply after 006_water_and_workouts.sql. Older profile rows keep working: new columns have safe defaults.

alter table public.profiles
  add column if not exists review_prompt_shown_at timestamptz,
  add column if not exists review_prompt_dismiss_count integer not null default 0
    check (review_prompt_dismiss_count between 0 and 100),
  add column if not exists review_prompt_last_dismissed_at timestamptz,
  add column if not exists review_submitted_at timestamptz;

grant update (
  review_prompt_shown_at,
  review_prompt_dismiss_count,
  review_prompt_last_dismissed_at,
  review_submitted_at
) on public.profiles to authenticated;

create table if not exists public.app_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  rating smallint not null check (rating between 1 and 5),
  comment text check (char_length(comment) <= 500),
  can_feature boolean not null default false,
  app_day integer,
  created_at timestamptz not null default now()
);

create index if not exists app_reviews_user_id_idx on public.app_reviews (user_id);

alter table public.app_reviews enable row level security;

drop policy if exists "own reviews insert" on public.app_reviews;
drop policy if exists "own reviews select" on public.app_reviews;
drop policy if exists "still signed in" on public.app_reviews;
create policy "own reviews insert" on public.app_reviews for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "own reviews select" on public.app_reviews for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "still signed in" on public.app_reviews as restrictive for all to authenticated
  using ((select public.live_session()));

revoke all on public.app_reviews from public, anon, authenticated;
grant select, insert on public.app_reviews to authenticated;

create or replace function public.sync_my_data(p_since bigint, p_changes jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  me uuid := auth.uid();
  my public.profiles;
  core jsonb := p_changes -> 'core';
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

    -- favorites: hearted meal IDs, kept across new 30-day plans
    if p_changes ? 'favorites' then
      my.favorites := coalesce(nullif(p_changes -> 'favorites', 'null'::jsonb), '[]'::jsonb);
    end if;
    if p_changes ? 'foodDislikes' then
      my.food_dislikes := coalesce(nullif(p_changes -> 'foodDislikes', 'null'::jsonb), '[]'::jsonb);
    end if;
    if p_changes ? 'foodLikes' then
      my.food_likes := coalesce(nullif(p_changes -> 'foodLikes', 'null'::jsonb), '[]'::jsonb);
    end if;
    if p_changes ? 'cycleNumber' then
      my.cycle_number := greatest(1, coalesce((p_changes ->> 'cycleNumber')::integer, 1));
    end if;
    if p_changes ? 'cycleStartDate' then
      my.cycle_start_date := case
        when p_changes ->> 'cycleStartDate' is null or p_changes ->> 'cycleStartDate' = '' then my.cycle_start_date
        else (p_changes ->> 'cycleStartDate')::date
      end;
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
      'cycleStartDate', coalesce(my.cycle_start_date, my.start_date),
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

  return jsonb_build_object('rev', v_rev, 'entries', v_out || coalesce(v_part, '{}'));
end
$$;
