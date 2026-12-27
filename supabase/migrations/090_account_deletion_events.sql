-- Anonymous leaving reasons for deleted accounts. Apply after 007.
-- No user id and no email: a row cannot be tied back to the person who left.
-- RLS is on and there are no policies, so only the service role can insert or read.

create table if not exists public.account_deletion_events (
  id uuid primary key default gen_random_uuid(),
  reason text null check (reason in (
    'too_expensive',
    'reached_goal',
    'meals_didnt_fit',
    'too_many_steps_or_notifications',
    'just_trying',
    'other'
  )),
  plan_day int null,
  created_at timestamptz not null default now()
);

alter table public.account_deletion_events enable row level security;

revoke all on public.account_deletion_events from public, anon, authenticated;
