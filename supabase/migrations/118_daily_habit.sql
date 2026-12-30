-- "Tonight's dinner", "Your week is ready", quiet hours, and at most two notifications a day. Adds columns and replaces
-- one function. Apply after 112 and after the deploy. Safe to run twice. Before it runs the app keeps working: the new
-- choices follow the older ones they replace, and the app itself holds to two a day.

-- Null: chosen before these existed. The app then reads dinner from meal_reminders and Sunday from weekly_grocery.
alter table public.notification_preferences
  add column if not exists tonight_dinner boolean,
  add column if not exists tonight_time text,
  add column if not exists week_ready boolean,
  add column if not exists week_ready_time text,
  add column if not exists quiet_start text,
  add column if not exists quiet_end text;

-- Takes a reminder before it is sent, so two runs at once can't both send it. False: somebody already has it, or this
-- person already had two that day.
create or replace function public.claim_push(p_user uuid, p_slot text, p_date date) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  -- Two different reminders at the same moment take turns, so a third can't slip through.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('push:' || p_user::text, 0));
  delete from public.notification_sends where user_id = p_user and local_date < p_date - 30;
  if (select count(*) from public.notification_sends where user_id = p_user and local_date = p_date) >= 2 then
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
