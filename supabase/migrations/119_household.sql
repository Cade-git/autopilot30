-- Household mode: one person cooks, up to three others can join with their own account to see the shared dinners and
-- one grocery list. Adds four tables and their functions, and changes nothing that exists except which keys food_state
-- takes. Apply after 118 and after the deploy. Safe to run twice. Before it runs the app keeps the household on the
-- device and hides invitations.

alter table public.food_state drop constraint if exists food_state_key_check;
alter table public.food_state add constraint food_state_key_check
  check (key ~ '^(stock:.{1,80}|portion:.{1,80}|eatingStyle|quickMeals|followedBefore|household|sharedDinners)$');

-- user_id is the person who cooks. Their account holds the plan and the list; nothing is copied here.
create table if not exists public.households (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
-- The key on user_id keeps everybody in one household at most.
create table if not exists public.household_members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  household_id uuid not null references public.households (id) on delete cascade,
  -- Which plate at the table is theirs, see HouseholdPerson.id.
  person_id text not null check (person_id ~ '^[a-z0-9]{1,12}$'),
  name text not null check (char_length(name) between 1 and 24),
  -- Their own breakfasts and lunches are on the shared list too.
  share_own boolean not null default true,
  joined_at timestamptz not null default now(),
  unique (household_id, person_id)
);
-- One open invitation per plate. Used once, then gone. Only a hash is kept, so nobody can join with what is stored here.
create table if not exists public.household_invites (
  household_id uuid not null references public.households (id) on delete cascade,
  person_id text not null check (person_id ~ '^[a-z0-9]{1,12}$'),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null,
  primary key (household_id, person_id)
);
-- What somebody else checked off a person's list. That person's own app takes it over and clears it.
create table if not exists public.household_checks (
  seq bigint generated always as identity,
  household_id uuid not null references public.households (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  plan_id text not null check (char_length(plan_id) between 1 and 40),
  week smallint not null check (week between 0 and 4),
  item_key text not null check (char_length(item_key) between 1 and 160),
  checked boolean not null,
  primary key (user_id, plan_id, week, item_key)
);
create index if not exists household_checks_household on public.household_checks (household_id);

-- The household of the person asking, as the cook or as somebody who joined. Definer, so the policies can use it
-- without asking themselves.
create or replace function public.my_household_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select household_id from public.household_members where user_id = auth.uid()),
    (select id from public.households where user_id = auth.uid()))
$$;

alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.household_invites enable row level security;
alter table public.household_checks enable row level security;

drop policy if exists "own household" on public.households;
create policy "own household" on public.households for select to authenticated using (id = (select public.my_household_id()));
drop policy if exists "own household" on public.household_members;
create policy "own household" on public.household_members for select to authenticated using (household_id = (select public.my_household_id()));
drop policy if exists "own household" on public.household_checks;
create policy "own household" on public.household_checks for select to authenticated using (household_id = (select public.my_household_id()));
-- Only the cook sees who was invited, and nobody reads the hash.
drop policy if exists "the cook" on public.household_invites;
create policy "the cook" on public.household_invites for select to authenticated
  using (household_id in (select id from public.households where user_id = (select auth.uid())));

do $$
declare t text;
begin
  foreach t in array array['households', 'household_members', 'household_invites', 'household_checks'] loop
    execute format('drop policy if exists "still signed in" on public.%I', t);
    execute format('create policy "still signed in" on public.%I as restrictive for all to authenticated using ((select public.live_session()))', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end
$$;
-- Reading only. Every change goes through a function below.
grant select on public.households, public.household_members, public.household_checks to authenticated;
grant select (household_id, person_id, expires_at) on public.household_invites to authenticated;

-- Everything the server needs to draw one person's view, limited to their own household by the policies above.
create or replace function public.my_household() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'id', h.id,
    'cook', h.user_id,
    'members', coalesce((select jsonb_agg(jsonb_build_object('user', m.user_id, 'person', m.person_id, 'name', m.name, 'shareOwn', m.share_own) order by m.joined_at)
      from public.household_members m where m.household_id = h.id), '[]'),
    'invites', coalesce((select jsonb_agg(jsonb_build_object('person', i.person_id, 'expires', i.expires_at))
      from public.household_invites i where i.household_id = h.id and i.expires_at > now()), '[]'),
    'checks', coalesce((select jsonb_agg(jsonb_build_object('seq', c.seq, 'user', c.user_id, 'plan', c.plan_id, 'week', c.week, 'key', c.item_key, 'checked', c.checked))
      from public.household_checks c where c.household_id = h.id), '[]'))
  from public.households h where h.id = public.my_household_id()
$$;

-- The functions below answer 'ok' or why not.

create or replace function public.household_invite(p_person text, p_token_hash text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  home uuid;
begin
  if me is null or not public.live_session() then return 'signed_out'; end if;
  if exists (select 1 from public.household_members where user_id = me) then return 'member'; end if;
  insert into public.households (user_id) values (me) on conflict (user_id) do nothing;
  select id into home from public.households where user_id = me for update;
  if exists (select 1 from public.household_members where household_id = home and person_id = p_person) then return 'taken'; end if;
  delete from public.household_invites where household_id = home and expires_at <= now();
  if (select count(*) from public.household_members where household_id = home)
     + (select count(*) from public.household_invites where household_id = home and person_id <> p_person) >= 3 then return 'full'; end if;
  -- A new link for the same plate replaces the old one.
  insert into public.household_invites (household_id, person_id, token_hash, expires_at) values (home, p_person, p_token_hash, now() + interval '7 days')
    on conflict (household_id, person_id) do update set token_hash = excluded.token_hash, expires_at = excluded.expires_at;
  return 'ok';
end
$$;

-- Takes an invitation back, or takes somebody who joined off the household.
create or replace function public.household_remove(p_person text) returns text
language plpgsql security definer set search_path = '' as $$
declare home uuid;
begin
  if auth.uid() is null or not public.live_session() then return 'signed_out'; end if;
  select id into home from public.households where user_id = auth.uid() for update;
  delete from public.household_invites where household_id = home and person_id = p_person;
  delete from public.household_checks c using public.household_members m
    where m.household_id = home and m.person_id = p_person and c.user_id = m.user_id;
  delete from public.household_members where household_id = home and person_id = p_person;
  return 'ok';
end
$$;

create or replace function public.household_leave() returns text
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.live_session() then return 'signed_out'; end if;
  delete from public.household_checks where user_id = auth.uid() and household_id = (select household_id from public.household_members where user_id = auth.uid());
  delete from public.household_members where user_id = auth.uid();
  return 'ok';
end
$$;

create or replace function public.household_join(p_token_hash text, p_name text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  home uuid;
  cook uuid;
  plate text;
begin
  if me is null or not public.live_session() then return 'signed_out'; end if;
  select h.id, h.user_id into home, cook from public.household_invites i join public.households h on h.id = i.household_id where i.token_hash = p_token_hash;
  if home is null then return 'invalid'; end if;
  -- The lock makes two people with links to one household, or one link used twice, take turns.
  perform 1 from public.households where id = home for update;
  select person_id into plate from public.household_invites where token_hash = p_token_hash and household_id = home and expires_at > now();
  if plate is null then return 'invalid'; end if;
  if cook = me then return 'own'; end if;
  if exists (select 1 from public.household_members where user_id = me) then return 'member'; end if;
  if exists (select 1 from public.household_members m join public.households h on h.id = m.household_id where h.user_id = me) then return 'cook'; end if;
  if (select count(*) from public.household_members where household_id = home) >= 3 then return 'full'; end if;
  insert into public.household_members (user_id, household_id, person_id, name) values (me, home, plate, p_name);
  -- Used. Links they had made for a household of their own stop working too.
  delete from public.household_invites where token_hash = p_token_hash;
  delete from public.households where user_id = me;
  return 'ok';
end
$$;

create or replace function public.household_share_own(p_on boolean) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.live_session() then return 'signed_out'; end if;
  update public.household_members set share_own = p_on where user_id = auth.uid();
  return 'ok';
end
$$;

-- Checks something off the list of somebody in the same household.
create or replace function public.household_check(p_user uuid, p_plan text, p_week int, p_key text, p_checked boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare home uuid;
begin
  if auth.uid() is null or not public.live_session() then return 'signed_out'; end if;
  home := public.my_household_id();
  if home is null or p_user = auth.uid() or not (
    exists (select 1 from public.households where id = home and user_id = p_user)
    or exists (select 1 from public.household_members where household_id = home and user_id = p_user and share_own)) then return 'invalid'; end if;
  -- One at a time per household, so the count below holds.
  perform 1 from public.households where id = home for update;
  delete from public.household_checks where user_id = p_user and plan_id = p_plan and week = p_week and item_key = p_key;
  if (select count(*) from public.household_checks where household_id = home) >= 600 then return 'full'; end if;
  insert into public.household_checks (household_id, user_id, plan_id, week, item_key, checked) values (home, p_user, p_plan, p_week, p_key, p_checked);
  return 'ok';
end
$$;

-- This person's own app has taken these over.
create or replace function public.household_checks_done(p_seqs bigint[]) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.live_session() then return 'signed_out'; end if;
  delete from public.household_checks where user_id = auth.uid() and seq = any (p_seqs);
  return 'ok';
end
$$;

-- One person's saved plan, for the server to work out what the others may see. Never for a browser.
create or replace function public.household_state(p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  -- Read as that person, for this call only.
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', p_user)::text, true);
  return jsonb_build_object(
    'entries', public.sync_my_data_v2(0, '{}', '{}') -> 'entries',
    'recipes', coalesce((select jsonb_agg(to_jsonb(r)) from public.custom_recipes r where r.user_id = p_user), '[]'));
end
$$;

-- Who sent an invitation, for the page it opens. The server asks, with the hash of the link somebody holds.
create or replace function public.household_invited_by(p_token_hash text) returns uuid
language sql stable security definer set search_path = '' as $$
  select h.user_id from public.household_invites i join public.households h on h.id = i.household_id
  where i.token_hash = p_token_hash and i.expires_at > now()
$$;

revoke execute on function public.my_household_id(), public.my_household(), public.household_invite(text, text), public.household_remove(text),
  public.household_leave(), public.household_join(text, text), public.household_share_own(boolean), public.household_check(uuid, text, int, text, boolean),
  public.household_checks_done(bigint[]), public.household_state(uuid), public.household_invited_by(text) from public, anon, authenticated;
grant execute on function public.my_household_id(), public.my_household(), public.household_invite(text, text), public.household_remove(text),
  public.household_leave(), public.household_join(text, text), public.household_share_own(boolean), public.household_check(uuid, text, int, text, boolean),
  public.household_checks_done(bigint[]) to authenticated;
grant execute on function public.household_state(uuid), public.household_invited_by(text) to service_role;
