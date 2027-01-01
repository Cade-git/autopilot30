-- Two indexes, so that reading one person's rows no longer means reading everybody's. No data and no rule changes.
-- Safe to run again. It doesn't depend on 119, 120 or 123, so it can run before them.

-- "My recipes" is read newest first each time the app opens, and every read is limited to the person's own rows.
create index if not exists custom_recipes_user_updated_idx on public.custom_recipes (user_id, updated_at desc);

-- Saving a phone, the reminder job and deleting an account all look up one person's phones.
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);
