-- Who takes an account's payments when it isn't our own checkout: an app store. Only adds an empty column, and is safe to run again.
-- Empty means the website's processor. Whatever connects a store later writes this column together with status and the dates.

alter table public.subscriptions add column if not exists billing_provider text
  check (billing_provider in ('apple', 'google'));
