-- "Tonight's dinner", "Your week is ready" on a day they choose, a pause, quiet hours, and at most one notification a
-- day plus the weekly one. Adds columns and replaces one function. Apply after 112 and after the deploy. Safe to run
-- twice. Before it runs the app keeps working: new choices wait on the device, and the app itself holds to one a day.

-- Null: chosen before these existed. The app then reads dinner, breakfast and lunch from meal_reminders and Sunday from weekly_grocery.
alter table public.notification_preferences
  add column if not exists tonight_dinner boolean,
  add column if not exists tonight_time text,
  add column if not exists week_ready boolean,
  add column if not exists week_ready_time text,
  add column if not exists week_ready_day text,
  add column if not exists paused_until text,
  add column if not exists breakfast_reminder boolean,
  add column if not exists lunch_reminder boolean,
  add column if not exists quiet_start text,
  add column if not exists quiet_end text;

-- Takes a reminder before it is sent, so two runs at once can't both send it. False: somebody already has it, or this
-- person already had one that day. "Your week is ready" is counted apart: once in seven days, also when its day is changed.
create or replace function public.claim_push(p_user uuid, p_slot text, p_date date) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  -- Two different reminders at the same moment take turns, so a second can't slip through.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('push:' || p_user::text, 0));
  delete from public.notification_sends where user_id = p_user and local_date < p_date - 30;
  if p_slot = 'week_ready' then
    if exists (select 1 from public.notification_sends where user_id = p_user and slot = 'week_ready' and local_date > p_date - 7) then
      return false;
    end if;
  elsif exists (select 1 from public.notification_sends where user_id = p_user and slot <> 'week_ready' and local_date = p_date) then
    return false;
  end if;
  insert into public.notification_sends (user_id, slot, local_date) values (p_user, p_slot, p_date) on conflict do nothing;
  return found;
end
$$;
revoke execute on function public.claim_push(uuid, text, date) from public, anon, authenticated;
grant execute on function public.claim_push(uuid, text, date) to service_role;

-- The app's own small values: how many days were followed in the months before this one.
alter table public.food_state drop constraint if exists food_state_key_check;
alter table public.food_state add constraint food_state_key_check
  check (key ~ '^(stock:.{1,80}|portion:.{1,80}|eatingStyle|quickMeals|followedBefore)$');
