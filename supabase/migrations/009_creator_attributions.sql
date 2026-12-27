-- Creator links: who sent each paying subscriber, and what each creator is owed.
-- Only the server and the project's owner can open any of this. It holds Stripe ids, never names or email addresses of buyers.

-- One line per creator you pay. Links work without it; add a line to give a code its share.
-- Example: insert into creators (code, name) values ('jo', 'Jo Example');  -- share_bps stays empty until a rate is decided; 100 = 1%
create table if not exists public.creators (
  code text primary key check (code ~ '^[a-z0-9][a-z0-9_-]{1,31}$'),
  name text not null,
  share_bps integer check (share_bps between 0 and 10000),
  created_at timestamptz not null default now()
);

-- The ledger. Lines are only ever added: a refund is a line of its own with a negative amount.
create table if not exists public.creator_attributions (
  id bigint generated always as identity primary key,
  source_id text not null unique, -- Stripe's id of the invoice, refund or dispute, so nothing counts twice
  kind text not null check (kind in ('conversion', 'renewal', 'refund', 'dispute')),
  creator_code text not null check (creator_code ~ '^[a-z0-9][a-z0-9_-]{1,31}$'),
  invoice_id text not null,
  subscription_id text,
  amount_cents integer not null,
  currency text not null,
  livemode boolean not null,
  share_bps integer, -- the creator's share when the payment was made; a later change does not touch old lines
  occurred_at timestamptz not null,
  created_at timestamptz not null default now(),
  check ((kind in ('conversion', 'renewal')) = (amount_cents > 0) and amount_cents <> 0)
);
create index if not exists creator_attributions_code on public.creator_attributions (creator_code, occurred_at);
create index if not exists creator_attributions_invoice on public.creator_attributions (invoice_id);

-- No policies on purpose: nobody who signs in to the app can read or write these.
alter table public.creators enable row level security;
alter table public.creator_attributions enable row level security;
revoke all on public.creators, public.creator_attributions from public, anon, authenticated;
grant select on public.creators, public.creator_attributions to service_role;

-- Adds one line. False when it was there already.
create or replace function public.log_creator_entry(p_entry jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.creator_attributions
    (source_id, kind, creator_code, invoice_id, subscription_id, amount_cents, currency, livemode, share_bps, occurred_at)
  select p_entry ->> 'source', p_entry ->> 'kind', p_entry ->> 'code', p_entry ->> 'invoice', p_entry ->> 'subscription',
    (p_entry ->> 'cents')::integer, p_entry ->> 'currency', (p_entry ->> 'livemode')::boolean,
    case when p_entry ->> 'kind' in ('refund', 'dispute')
      -- What was paid out at one share is taken back at the same share.
      then (select a.share_bps from public.creator_attributions a where a.source_id = p_entry ->> 'invoice')
      else (select c.share_bps from public.creators c where c.code = p_entry ->> 'code') end,
    to_timestamp((p_entry ->> 'at')::double precision)
  on conflict (source_id) do nothing;
  return found;
end
$$;
revoke execute on function public.log_creator_entry(jsonb) from public, anon, authenticated;
grant execute on function public.log_creator_entry(jsonb) to service_role;

-- What each creator earned per month (UTC), real payments only. Open it in the Supabase table editor.
-- owed_cents stays empty until the creator has a share.
create or replace view public.creator_payouts with (security_invoker = true) as
select
  a.creator_code,
  max(c.name) as creator_name,
  to_char(a.occurred_at at time zone 'UTC', 'YYYY-MM') as month,
  a.currency,
  count(*) filter (where a.kind = 'conversion') as new_subscribers,
  count(*) filter (where a.kind = 'renewal') as renewals,
  coalesce(sum(a.amount_cents) filter (where a.amount_cents > 0), 0) as paid_cents,
  coalesce(-sum(a.amount_cents) filter (where a.amount_cents < 0), 0) as returned_cents,
  sum(a.amount_cents) as net_cents,
  round(sum(a.amount_cents::numeric * coalesce(a.share_bps, c.share_bps)) / 10000) as owed_cents
from public.creator_attributions a
left join public.creators c on c.code = a.creator_code
where a.livemode
group by a.creator_code, month, a.currency;
revoke all on public.creator_payouts from public, anon, authenticated;
grant select on public.creator_payouts to service_role;
