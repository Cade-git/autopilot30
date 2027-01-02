-- What a consent row needs to be proof: which browser agreed, and from which address (hashed, never the address
-- itself). Apply after 095. Can be run twice. Rows from before this migration keep these two columns empty.
alter table public.consent_events add column if not exists user_agent text;
alter table public.consent_events add column if not exists ip_hash text;

alter table public.consent_events enable row level security;
revoke all on public.consent_events from public, anon, authenticated;
