-- Who sent each new account, free or paid. Written once when the account is made, so it follows the person to every device.
-- Apply after 010_food_cache. Can be run twice.

create table if not exists public.signup_attributions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  ref_code text not null check (ref_code ~ '^[a-z0-9][a-z0-9_-]{1,31}$'),
  created_at timestamptz not null default now()
);
create index if not exists signup_attributions_ref on public.signup_attributions (ref_code, created_at);

-- People may see who is credited for their own account, and never change it.
alter table public.signup_attributions enable row level security;
drop policy if exists "own signup attribution" on public.signup_attributions;
drop policy if exists "still signed in" on public.signup_attributions;
create policy "own signup attribution" on public.signup_attributions for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "still signed in" on public.signup_attributions as restrictive for all to authenticated
  using ((select public.live_session()));
revoke all on public.signup_attributions from public, anon, authenticated;
grant select on public.signup_attributions to authenticated;
grant select on public.signup_attributions to service_role;

-- Accounts made while the code was kept in the sign-in service's own metadata.
insert into public.signup_attributions (user_id, ref_code, created_at)
select u.id, lower(u.raw_user_meta_data ->> 'ref'), p.created_at
from auth.users u join public.profiles p on p.user_id = u.id
where lower(u.raw_user_meta_data ->> 'ref') ~ '^[a-z0-9][a-z0-9_-]{1,31}$'
on conflict (user_id) do nothing;

-- Credits a brand-new account to a code. The first one stays, and signing in to an older account never counts.
create or replace function public.record_signup_ref(p_user uuid, p_ref text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.signup_attributions (user_id, ref_code)
  select p.user_id, p_ref from public.profiles p
  where p.user_id = p_user and p.created_at > now() - interval '10 minutes'
  on conflict (user_id) do nothing;
  return found;
end
$$;
create or replace function public.get_signup_ref(p_user uuid) returns text
language sql stable security definer set search_path = '' as $$
  select ref_code from public.signup_attributions where user_id = p_user
$$;
revoke execute on function public.record_signup_ref(uuid, text), public.get_signup_ref(uuid) from public, anon, authenticated;
grant execute on function public.record_signup_ref(uuid, text), public.get_signup_ref(uuid) to service_role;

-- New accounts per code and month (UTC). Payments are in creator_payouts. Open it in the Supabase table editor.
create or replace view public.creator_signups with (security_invoker = true) as
select
  s.ref_code as creator_code,
  max(c.name) as creator_name,
  to_char(s.created_at at time zone 'UTC', 'YYYY-MM') as month,
  count(*) as signups
from public.signup_attributions s
left join public.creators c on c.code = s.ref_code
group by s.ref_code, 3;
revoke all on public.creator_signups from public, anon, authenticated;
grant select on public.creator_signups to service_role;
