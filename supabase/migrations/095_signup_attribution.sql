-- Who sent each new account to us (?ref= and utm_source). Apply after 094. Can be run twice.
-- user_metadata can be edited by the person it belongs to, so it can't decide who gets paid. This table can:
-- people may read their own row, only the server writes, and a row never changes once it is there.

do $$
declare
  first_run boolean := to_regclass('public.signup_attribution') is null;
begin
  create table if not exists public.signup_attribution (
    user_id uuid primary key references auth.users (id) on delete cascade,
    ref text check (ref ~ '^[A-Za-z0-9_-]{1,64}$'),
    utm_source text check (utm_source ~ '^[A-Za-z0-9_-]{1,64}$'),
    -- 'backfill' rows were copied from user_metadata, which their owner could have edited before this migration.
    method text not null check (method in ('email', 'google', 'backfill')),
    created_at timestamptz not null default now(),
    check (ref is not null or utm_source is not null)
  );

  -- Only the first time. Later on, user_metadata must never find its way in here again.
  if first_run then
    insert into public.signup_attribution (user_id, ref, utm_source, method)
    select id, ref, utm_source, 'backfill'
    from (
      select id,
        substring(btrim(raw_user_meta_data ->> 'ref') from '^[A-Za-z0-9_-]{1,64}$') as ref,
        substring(btrim(raw_user_meta_data ->> 'utm_source') from '^[A-Za-z0-9_-]{1,64}$') as utm_source
      from auth.users
    ) old
    where ref is not null or utm_source is not null
    on conflict (user_id) do nothing;
  end if;
end
$$;

create index if not exists signup_attribution_ref_idx on public.signup_attribution (ref) where ref is not null;

alter table public.signup_attribution enable row level security;
revoke all on public.signup_attribution from public, anon, authenticated;
grant select on public.signup_attribution to authenticated;
drop policy if exists "own signup attribution select" on public.signup_attribution;
create policy "own signup attribution select" on public.signup_attribution for select to authenticated
  using ((select auth.uid()) = user_id);

-- Write once, for the server too.
create or replace function public.signup_attribution_is_final() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'signup_attribution rows never change';
end
$$;
drop trigger if exists signup_attribution_is_final on public.signup_attribution;
create trigger signup_attribution_is_final before update on public.signup_attribution
  for each row execute function public.signup_attribution_is_final();

-- True when this call wrote the row. False: there already was one, and it stays as it is.
create or replace function public.record_signup_attribution(p_user uuid, p_ref text, p_utm_source text, p_method text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.signup_attribution (user_id, ref, utm_source, method)
  values (p_user, p_ref, p_utm_source, p_method)
  on conflict (user_id) do nothing;
  return found;
end
$$;
revoke execute on function public.signup_attribution_is_final(), public.record_signup_attribution(uuid, text, text, text)
  from public, anon, authenticated;
grant execute on function public.record_signup_attribution(uuid, text, text, text) to service_role;
