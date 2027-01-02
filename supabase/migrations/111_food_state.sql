-- Food at home, resized portions, the eating style and "Quick meals only", per person. Adds one table and one function
-- and changes nothing that exists: production code that doesn't know them keeps calling sync_my_data as before.
-- Apply after 110_meal_library.sql. Safe to run twice.

create table if not exists public.food_state (
  user_id uuid not null references auth.users (id) on delete cascade,
  -- stock:<food>, portion:<plan>:<day>:<slot>, eatingStyle or quickMeals
  key text not null check (key ~ '^(stock:.{1,80}|portion:.{1,80}|eatingStyle|quickMeals)$'),
  -- Null once removed, so the person's other devices hear about it.
  value jsonb check (pg_column_size(value) < 2000),
  rev bigint not null default 0,
  primary key (user_id, key)
);
create index if not exists food_state_changes on public.food_state (user_id, rev);

alter table public.food_state enable row level security;
drop policy if exists "own food" on public.food_state;
create policy "own food" on public.food_state for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "still signed in" on public.food_state;
create policy "still signed in" on public.food_state as restrictive for all to authenticated using ((select public.live_session()));
revoke all on public.food_state from public, anon, authenticated;
grant select, insert, update, delete on public.food_state to authenticated;

-- The same as sync_my_data, with these values beside it. Runs as the signed-in person, so the policies above hold.
create or replace function public.sync_my_data_v2(p_since bigint, p_changes jsonb, p_food jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  me uuid := auth.uid();
  v_rev bigint;
  v_plan text;
  v_result jsonb;
  v_part jsonb;
begin
  if jsonb_typeof(coalesce(p_food, '{}')) <> 'object' or (select count(*) from jsonb_object_keys(coalesce(p_food, '{}'))) > 1500 then
    raise exception 'Too many food values';
  end if;
  -- The lock makes one person's devices take turns.
  select rev into v_rev from public.profiles where user_id = me for update;
  if not found then return null; end if;

  if coalesce(p_food, '{}') <> '{}'::jsonb then
    v_rev := v_rev + 1;
    update public.profiles set rev = v_rev where user_id = me;
    insert into public.food_state (user_id, key, value, rev)
      select me, f.key, nullif(f.value, 'null'::jsonb), v_rev from jsonb_each(p_food) f
      on conflict (user_id, key) do update set value = excluded.value, rev = excluded.rev;
    -- Nobody has this much food at home. Keep the newest.
    delete from public.food_state where user_id = me and key in (
      select key from public.food_state where user_id = me order by (value is not null) desc, rev desc, key offset 1500);
  end if;

  v_result := public.sync_my_data(p_since, p_changes);

  -- Portions belong to one plan.
  select plan_id into v_plan from public.profiles where user_id = me;
  delete from public.food_state where user_id = me and starts_with(key, 'portion:') and split_part(key, ':', 2) is distinct from v_plan;

  select jsonb_object_agg(key, value) into v_part from public.food_state
    where user_id = me and rev > p_since and (value is not null or p_since > 0);
  return jsonb_set(v_result, '{entries}', (v_result -> 'entries') || coalesce(v_part, '{}'));
end
$$;
revoke execute on function public.sync_my_data_v2(bigint, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.sync_my_data_v2(bigint, jsonb, jsonb) to authenticated;
