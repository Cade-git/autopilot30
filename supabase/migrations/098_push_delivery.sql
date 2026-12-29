-- Reminders that arrive on time, once. Apply after 097. Can be run twice. Server only.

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

-- Saves a device for whoever is signed in on it now, and takes it away from anybody who was before. Ten are plenty.
create or replace function public.save_push_device(p_user uuid, p_endpoint text, p_p256dh text, p_auth text, p_agent text) returns void
language sql security definer set search_path = '' as $$
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent) values (p_user, p_endpoint, p_p256dh, p_auth, p_agent)
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
    user_agent = excluded.user_agent, updated_at = now();
  delete from public.push_subscriptions where id in (
    select id from public.push_subscriptions where user_id = p_user order by (endpoint = p_endpoint) desc, updated_at desc offset 10)
$$;

-- Calls the reminder route. The address and the secret come from Supabase Vault, never from this file:
--   select vault.create_secret('<the value of CRON_SECRET in Vercel>', 'cron_secret');
--   select vault.create_secret('https://easylean.app', 'site_url');   -- optional, this is the default
create or replace function public.call_push_cron() returns void
language plpgsql security definer set search_path = '' as $$
declare
  secret text;
  site text;
begin
  select decrypted_secret into secret from vault.decrypted_secrets where name = 'cron_secret';
  select decrypted_secret into site from vault.decrypted_secrets where name = 'site_url';
  if secret is null then
    raise warning 'Reminders are not sent: add cron_secret to Supabase Vault';
    return;
  end if;
  perform net.http_get(
    url := coalesce(site, 'https://easylean.app') || '/api/cron/notifications',
    headers := jsonb_build_object('Authorization', 'Bearer ' || secret),
    timeout_milliseconds := 60000);
end
$$;

revoke execute on function public.push_people(uuid, integer), public.claim_push(uuid, text, date), public.release_push(uuid, text, date),
  public.save_push_device(uuid, text, text, text, text), public.call_push_cron() from public, anon, authenticated;
grant execute on function public.push_people(uuid, integer), public.claim_push(uuid, text, date), public.release_push(uuid, text, date),
  public.save_push_device(uuid, text, text, text, text) to service_role;
revoke execute on function public.call_push_cron() from service_role;

-- Every five minutes. Vercel's free plan only starts jobs once a day, so the database is the clock.
do $$
begin
  if (select count(*) from pg_catalog.pg_available_extensions where name in ('pg_cron', 'pg_net')) < 2 then
    raise notice 'pg_cron and pg_net are not available here, so nothing was scheduled';
    return;
  end if;
  create extension if not exists pg_net;
  create extension if not exists pg_cron;
  -- Scheduling under the same name replaces the earlier job.
  perform cron.schedule('easylean-notifications', '*/5 * * * *', 'select public.call_push_cron()');
end
$$;
