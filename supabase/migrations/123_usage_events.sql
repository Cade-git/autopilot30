-- Funnel steps, kept by us so that they can be deleted with the account. Apply after 120, before counting is switched on.
-- Can be run twice. Server only: no browser can read or write either table.

-- What somebody chose about being counted, with the words they saw.
create table if not exists public.usage_choices (
  id bigint generated always as identity primary key,
  -- Made up on the device when somebody allows counting. Forgotten there when they sign out or opt out.
  visitor uuid not null,
  user_id uuid references auth.users (id) on delete cascade,
  allowed boolean not null,
  notice_version text not null check (char_length(notice_version) between 1 and 60),
  notice_text text not null check (char_length(notice_text) <= 12000),
  created_at timestamptz not null default now()
);
create index if not exists usage_choices_visitor on public.usage_choices (visitor, id desc);
create index if not exists usage_choices_user on public.usage_choices (user_id, id desc);

-- A step holds its name and the day. No answers, food or weight.
create table if not exists public.usage_events (
  visitor uuid not null,
  user_id uuid references auth.users (id) on delete cascade,
  step text not null check (step in ('Landing', 'Quiz Start', 'Quiz Step 1', 'Quiz Step 2', 'Quiz Step 3', 'Quiz Step 4', 'Quiz Step 5',
    'Sign Up', 'First Plan', 'Day 1 Active', 'Day 7 Return')),
  day date not null default current_date,
  primary key (visitor, step)
);
create index if not exists usage_events_user on public.usage_events (user_id);

alter table public.usage_choices enable row level security;
alter table public.usage_events enable row level security;
revoke all on public.usage_choices, public.usage_events from public, anon, authenticated;

-- Stores a choice. "No" deletes everything counted for this device and this account.
create or replace function public.usage_choose(p_visitor uuid, p_user uuid, p_allowed boolean, p_version text, p_text text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.usage_choices (visitor, user_id, allowed, notice_version, notice_text) values (p_visitor, p_user, p_allowed, p_version, p_text);
  if not p_allowed then delete from public.usage_events where visitor = p_visitor or user_id = p_user; end if;
end
$$;

-- Stores steps for somebody who allowed it, and ties the device's earlier ones to the account they now use.
-- False when the latest choice of this device or this account is not a yes to this notice.
create or replace function public.usage_steps(p_visitor uuid, p_user uuid, p_steps jsonb, p_version text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce((select allowed and notice_version = p_version from public.usage_choices where visitor = p_visitor order by id desc limit 1), false)
    or not coalesce((select allowed from public.usage_choices where user_id = p_user order by id desc limit 1), true) then
    delete from public.usage_events where visitor = p_visitor;
    return false;
  end if;
  -- One device id never joins two accounts.
  if exists (select 1 from public.usage_choices where visitor = p_visitor and user_id is not null and user_id is distinct from p_user) then return false; end if;
  if p_user is not null then
    update public.usage_choices set user_id = p_user where visitor = p_visitor and user_id is null;
    update public.usage_events set user_id = p_user where visitor = p_visitor and user_id is null;
  end if;
  insert into public.usage_events (visitor, user_id, step) select p_visitor, p_user, s from jsonb_array_elements_text(p_steps) s on conflict do nothing;
  -- Nobody can ask for these to be deleted with an account, so they don't stay.
  delete from public.usage_events where user_id is null and day < current_date - 90;
  return true;
end
$$;
revoke execute on function public.usage_choose(uuid, uuid, boolean, text, text), public.usage_steps(uuid, uuid, jsonb, text) from public, anon, authenticated;
grant execute on function public.usage_choose(uuid, uuid, boolean, text, text), public.usage_steps(uuid, uuid, jsonb, text) to service_role;
