-- Clickwrap consent log. Apply after 091_sync_meal_slot_delete.sql. 092 is reserved.
-- Server writes with the secret key only. RLS is on and there are no public policies.

create table if not exists public.consent_events (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  accepted_at timestamptz not null default now(),
  terms_version text not null,
  privacy_version text not null,
  method text not null check (method in ('email', 'google'))
);

create index if not exists consent_events_user_id_idx on public.consent_events (user_id);

alter table public.consent_events enable row level security;

revoke all on public.consent_events from public, anon, authenticated;
