-- What the reminder job (app/api/cron/notifications) needs. Server only, except for saving a device.
-- Apply after 012_funnel_events. Can be run twice.

-- Everyone with reminders on and a device to send them to, a page at a time.
create or replace function public.push_people(p_after uuid, p_limit integer) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('user_id', n.user_id, 'prefs', to_jsonb(n), 'devices', d.devices) order by n.user_id), '[]')
  from (
    select * from public.notification_preferences n
    where n.enabled and (p_after is null or n.user_id > p_after)
      and exists (select 1 from public.push_subscriptions s where s.user_id = n.user_id)
    order by n.user_id limit least(p_limit, 500)
  ) n, lateral (
    select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)) as devices
    from public.push_subscriptions s where s.user_id = n.user_id
  ) d
$$;

-- What one person's day looks like, for the text of a reminder. meals is null when the plan has no such day.
create or replace function public.push_day(p_user uuid, p_date date) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'day', p_date - p.start_date + 1,
    'calorieTarget', p.calorie_target,
    'stepTarget', p.step_target,
    'adjustments', p.adjustments,
    'subscription', to_jsonb(s),
    'meals', (
      select jsonb_agg(jsonb_build_object('slot', m.key, 'mealId', coalesce(l.meal_swaps -> m.key ->> 'mealId', m.value #>> '{}'),
        'fastFoodOrderId', l.meal_swaps -> m.key ->> 'fastFoodOrderId', 'eaten', coalesce(l.meals_eaten ? m.key, false)))
      from jsonb_each(p.plan -> (p_date - p.start_date + 1)::text) m
      left join public.daily_logs l on l.user_id = p.user_id and l.day_index = p_date - p.start_date + 1),
    'recipes', (select coalesce(jsonb_object_agg(c.id, c.title), '{}') from public.custom_recipes c where c.user_id = p.user_id))
  from public.profiles p left join public.subscriptions s on s.user_id = p.user_id
  where p.user_id = p_user
$$;

-- Takes a reminder before it is sent, so two runs at once can't both send it. False: somebody already has it.
create or replace function public.claim_push(p_user uuid, p_slot text, p_date date) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.notification_sends where user_id = p_user and local_date < p_date - 30;
  insert into public.notification_sends (user_id, slot, local_date) values (p_user, p_slot, p_date) on conflict do nothing;
  return found;
end
$$;
-- Gives it back when no device could be reached, so the next run tries again.
create or replace function public.release_push(p_user uuid, p_slot text, p_date date) returns void
language sql security definer set search_path = '' as $$
  delete from public.notification_sends where user_id = p_user and slot = p_slot and local_date = p_date
$$;

-- Saves a device for whoever is signed in on it now, and takes it away from anybody who was before. Ten devices are plenty.
create or replace function public.save_push_device(p_user uuid, p_endpoint text, p_p256dh text, p_auth text, p_agent text) returns void
language sql security definer set search_path = '' as $$
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent) values (p_user, p_endpoint, p_p256dh, p_auth, p_agent)
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
    user_agent = excluded.user_agent, updated_at = now();
  delete from public.push_subscriptions where id in (
    select id from public.push_subscriptions where user_id = p_user order by (endpoint = p_endpoint) desc, updated_at desc offset 10)
$$;

revoke execute on function public.push_people(uuid, integer), public.push_day(uuid, date), public.claim_push(uuid, text, date),
  public.release_push(uuid, text, date), public.save_push_device(uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.push_people(uuid, integer), public.push_day(uuid, date), public.claim_push(uuid, text, date),
  public.release_push(uuid, text, date), public.save_push_device(uuid, text, text, text, text) to service_role;
