-- One reminder a day, at most, about food at home. Adds a column and a function and changes nothing that exists.
-- Apply after 111_food_state.sql. Safe to run twice.

alter table public.notification_preferences add column if not exists use_soon boolean not null default true;

-- What the reminder job needs to know about one person's kitchen and plan, in the same words the app syncs. Null when
-- there is no food at home, so most people cost one quick look. Server only.
create or replace function public.push_kitchen(p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.food_state where user_id = p_user and starts_with(key, 'stock:') and (value ->> 'qty')::numeric > 0
  ) then
    return null;
  end if;
  -- Read as that person, for this call only.
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', p_user)::text, true);
  return jsonb_build_object(
    'entries', public.sync_my_data_v2(0, '{}', '{}') -> 'entries',
    'recipes', coalesce((select jsonb_agg(to_jsonb(r)) from public.custom_recipes r where r.user_id = p_user), '[]'));
end
$$;
revoke execute on function public.push_kitchen(uuid) from public, anon, authenticated;
grant execute on function public.push_kitchen(uuid) to service_role;
