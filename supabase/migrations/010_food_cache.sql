-- Answers from USDA and Open Food Facts, kept for up to a day and shared by all servers, so a rush of visitors searching for
-- the same foods asks the databases once. Server only. It holds what was searched for, never who searched.
create table if not exists public.food_cache (
  key text primary key check (length(key) between 3 and 100), -- "q:greek yogurt" or "b:3017624010701"
  foods jsonb not null check (jsonb_typeof(foods) = 'array' and pg_column_size(foods) < 40000),
  expires_at timestamptz not null
);
create index if not exists food_cache_expiry on public.food_cache (expires_at);
alter table public.food_cache enable row level security;
revoke all on public.food_cache from public, anon, authenticated;

create or replace function public.get_cached_foods(p_key text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select foods from public.food_cache where key = p_key and expires_at > now()
$$;

create or replace function public.cache_foods(p_key text, p_foods jsonb, p_minutes integer) returns void
language sql security definer set search_path = '' as $$
  delete from public.food_cache where key in (select key from public.food_cache where expires_at < now() order by expires_at limit 200);
  insert into public.food_cache (key, foods, expires_at) values (p_key, p_foods, now() + make_interval(mins => least(p_minutes, 1440)))
  on conflict (key) do update set foods = excluded.foods, expires_at = excluded.expires_at;
$$;

revoke execute on function public.get_cached_foods(text), public.cache_foods(text, jsonb, integer) from public, anon, authenticated;
grant execute on function public.get_cached_foods(text), public.cache_foods(text, jsonb, integer) to service_role;
