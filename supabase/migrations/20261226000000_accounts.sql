-- Accounts, subscription status and everything a person logs.
-- Only our server may touch this, with the secret key, through the functions below. Browsers have no
-- access at all: row level security is on with no policies, and the public roles have no grants.

create table public.accounts (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  created_at timestamptz not null default now(),
  -- Cookies carry this number and only work while it is the same. A password reset and a first Google
  -- sign-in raise it, which signs everyone out.
  session_no integer not null default 0,
  google_linked boolean not null default false,
  -- Stripe ids start with "live:" or "test:", so one side never counts on the other.
  stripe_customer text unique,
  checkout text,
  subscription text,
  billing_plan text,
  subscription_status text,
  period_start timestamptz,
  period_end timestamptz,
  cancels_at timestamptz,
  billing_checked_at timestamptz,
  plans_month text,
  plans_used integer not null default 0,
  rev bigint not null default 0
);

-- One row per thing that can change on its own (one meal, one day's water, one grocery check), so
-- two devices only collide when they change the same thing. The newest write wins. See lib/sync.ts.
create table public.entries (
  user_id uuid not null references public.accounts (id) on delete cascade,
  key text not null check (length(key) <= 300),
  value jsonb,
  rev bigint not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);
create index entries_changes on public.entries (user_id, rev);

create index accounts_email on public.accounts (email);

create table public.attempts (
  key text primary key,
  count integer not null,
  resets_at timestamptz not null
);

alter table public.accounts enable row level security;
alter table public.entries enable row level security;
alter table public.attempts enable row level security;
revoke all on public.accounts, public.entries, public.attempts from public, anon, authenticated;

create function public.get_account(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select to_jsonb(a) from public.accounts a where a.id = p_id
$$;

create function public.get_account_by_customer(p_customer text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select to_jsonb(a) from public.accounts a where a.stripe_customer = p_customer
$$;

create function public.open_account(p_id uuid, p_email text) returns jsonb
language sql security definer set search_path = '' as $$
  insert into public.accounts as a (id, email) values (p_id, p_email)
  on conflict (id) do update set email = excluded.email
  returning to_jsonb(a)
$$;

-- Changes only the fields that are given.
create function public.update_account(p_id uuid, p_fields jsonb) returns jsonb
language sql security definer set search_path = '' as $$
  update public.accounts a set
    (google_linked, stripe_customer, checkout, subscription, billing_plan,
     subscription_status, period_start, period_end, cancels_at, billing_checked_at) =
    (select r.google_linked, r.stripe_customer, r.checkout, r.subscription, r.billing_plan,
            r.subscription_status, r.period_start, r.period_end, r.cancels_at, r.billing_checked_at
       from jsonb_populate_record(a, p_fields) r)
  where a.id = p_id
  returning to_jsonb(a)
$$;

-- The session number of an address, read before its password is checked. 0 when there is no account yet.
create function public.session_of(p_email text) returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce((select a.session_no from public.accounts a where a.email = p_email order by a.created_at desc limit 1), 0)
$$;

-- Signs out every device and returns the new session number.
create function public.end_sessions(p_id uuid) returns integer
language sql security definer set search_path = '' as $$
  update public.accounts set session_no = session_no + 1 where id = p_id returning session_no
$$;

-- Counts one new plan this month; false when none are left.
create function public.use_plan(p_id uuid, p_month text, p_max integer) returns boolean
language sql security definer set search_path = '' as $$
  with used as (
    update public.accounts set
      plans_used = case when plans_month = p_month then plans_used + 1 else 1 end,
      plans_month = p_month
    where id = p_id and (plans_month is distinct from p_month or plans_used < p_max)
    returning 1
  )
  select exists (select 1 from used)
$$;

-- Counts one try; false when there have been too many.
create function public.take_attempt(p_key text, p_max integer, p_seconds integer) returns boolean
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  delete from public.attempts where resets_at < now() - interval '1 day';
  insert into public.attempts as t (key, count, resets_at)
  values (p_key, 1, now() + make_interval(secs => p_seconds))
  on conflict (key) do update set
    count = case when t.resets_at <= now() then 1 else t.count + 1 end,
    resets_at = case when t.resets_at <= now() then excluded.resets_at else t.resets_at end
  returning count into n;
  return n <= p_max;
end
$$;

-- Saves this device's changes and returns everything that changed since it last asked.
create function public.sync_entries(p_id uuid, p_since bigint, p_changes jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_rev bigint;
  v_plan text;
begin
  -- The lock makes one person's devices take turns.
  select rev into v_rev from public.accounts where id = p_id for update;
  if not found then return null; end if;

  if p_changes <> '{}'::jsonb then
    v_rev := v_rev + 1;
    update public.accounts set rev = v_rev where id = p_id;
    insert into public.entries (user_id, key, value, rev)
    select p_id, c.key, nullif(c.value, 'null'::jsonb), v_rev from jsonb_each(p_changes) c
    on conflict (user_id, key) do update set value = excluded.value, rev = excluded.rev, updated_at = now();

    -- Meals and grocery checks belong to one plan. Drop those of plans that have been replaced.
    select value ->> 'planId' into v_plan from public.entries where user_id = p_id and key = 'core';
    delete from public.entries
    where user_id = p_id and split_part(key, ':', 1) in ('meal', 'grocery', 'adjust')
      and split_part(key, ':', 2) is distinct from v_plan;

    if (select count(*) from public.entries where user_id = p_id) > 20000 then
      raise exception 'too many entries';
    end if;
  end if;

  return jsonb_build_object('rev', v_rev, 'entries', coalesce(
    (select jsonb_object_agg(key, value) from public.entries where user_id = p_id and rev > p_since), '{}'::jsonb));
end
$$;

revoke execute on function
  public.get_account(uuid), public.get_account_by_customer(text), public.open_account(uuid, text),
  public.session_of(text), public.end_sessions(uuid),
  public.update_account(uuid, jsonb), public.use_plan(uuid, text, integer),
  public.take_attempt(text, integer, integer), public.sync_entries(uuid, bigint, jsonb)
  from public, anon, authenticated;
grant execute on function
  public.get_account(uuid), public.get_account_by_customer(text), public.open_account(uuid, text),
  public.session_of(text), public.end_sessions(uuid),
  public.update_account(uuid, jsonb), public.use_plan(uuid, text, integer),
  public.take_attempt(text, integer, integer), public.sync_entries(uuid, bigint, jsonb)
  to service_role;
