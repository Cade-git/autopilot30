-- A sign-in that has ended must not reach recipes, devices or reminders either, as with every other table since 001.
-- Apply after 013_push_cron. Can be run twice.
drop policy if exists "still signed in" on public.custom_recipes;
drop policy if exists "still signed in" on public.push_subscriptions;
drop policy if exists "still signed in" on public.notification_preferences;
create policy "still signed in" on public.custom_recipes as restrictive for all to authenticated using ((select public.live_session()));
create policy "still signed in" on public.push_subscriptions as restrictive for all to authenticated using ((select public.live_session()));
create policy "still signed in" on public.notification_preferences as restrictive for all to authenticated using ((select public.live_session()));

-- Devices are saved by the server alone (save_push_device), which checks the address.
revoke insert, update on public.push_subscriptions from authenticated;
