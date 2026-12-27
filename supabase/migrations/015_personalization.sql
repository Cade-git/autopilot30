-- Personal answers: allergies, usual steps, cooking time, budget, snack, weekly calorie changes and learned tastes.
-- Apply after 007_app_reviews.sql. It does not depend on 008 to 014, and nothing already saved is touched.

-- One small value per row, so allergies set on the phone and a cooking time set on the laptop both survive.
-- A removed answer stays as a JSON null, which is how other devices learn that it is gone.
create table if not exists public.personalization (
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  key text not null check (key ~ '^(personal|taste):[A-Za-z0-9_-]{1,64}$'),
  value jsonb not null check (pg_column_size(value) < 16000),
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);

alter table public.personalization enable row level security;

drop policy if exists "own personalization select" on public.personalization;
drop policy if exists "own personalization insert" on public.personalization;
drop policy if exists "own personalization update" on public.personalization;
drop policy if exists "own personalization delete" on public.personalization;
drop policy if exists "still signed in" on public.personalization;
create policy "own personalization select" on public.personalization for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "own personalization insert" on public.personalization for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "own personalization update" on public.personalization for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own personalization delete" on public.personalization for delete to authenticated
  using ((select auth.uid()) = user_id);
create policy "still signed in" on public.personalization as restrictive for all to authenticated
  using ((select public.live_session()));

revoke all on public.personalization from public, anon, authenticated;
grant select, insert, update, delete on public.personalization to authenticated;

-- Saves changed answers and returns all of this person's answers. Runs as the person, so the policies above decide.
create or replace function public.sync_my_personal(p_changes jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then return null; end if;
  if p_changes is not null and p_changes <> '{}'::jsonb then
    insert into public.personalization as p (user_id, key, value)
      select me, c.key, c.value from jsonb_each(p_changes) c
    on conflict (user_id, key) do update set value = excluded.value, updated_at = now();
    if (select count(*) from public.personalization where user_id = me) > 400 then
      raise exception 'too many personal values';
    end if;
  end if;
  return (select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) from public.personalization where user_id = me);
end;
$$;

revoke all on function public.sync_my_personal(jsonb) from public, anon;
grant execute on function public.sync_my_personal(jsonb) to authenticated;
