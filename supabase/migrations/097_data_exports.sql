-- "Download my data" (app/api/account/export). Apply after 096. Can be run twice.

-- One row per download, so an account taken over by somebody else leaves a trace. Server only.
create table if not exists public.data_exports (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  exported_at timestamptz not null default now(),
  user_agent text,
  ip_hash text
);
create index if not exists data_exports_user_id_idx on public.data_exports (user_id);
alter table public.data_exports enable row level security;
revoke all on public.data_exports from public, anon, authenticated;

-- Everything stored for one person: their rows of every table that has a user_id, so a table added later is never
-- forgotten. Writes the log row first; without a log there is no export.
create or replace function public.export_my_data(p_user uuid, p_user_agent text, p_ip_hash text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  found_table text;
  found_rows jsonb;
  result jsonb := '{}';
begin
  insert into public.data_exports (user_id, user_agent, ip_hash) values (p_user, p_user_agent, p_ip_hash);
  for found_table in
    select c.relname::text
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
    join pg_catalog.pg_attribute a on a.attrelid = c.oid and a.attname = 'user_id' and not a.attisdropped
    where c.relkind in ('r', 'p') and a.atttypid = 'uuid'::regtype
    order by 1
  loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x) - ''user_id''), ''[]'') from public.%I x where x.user_id = $1', found_table)
      into found_rows using p_user;
    -- The keys that let a server send to this device open something, so they stay out of a file people pass around.
    if found_table = 'push_subscriptions' then
      select coalesce(jsonb_agg(r - 'p256dh' - 'auth'), '[]') into found_rows from jsonb_array_elements(found_rows) r;
    end if;
    result := result || jsonb_build_object(found_table, found_rows);
  end loop;
  return result;
end
$$;
revoke execute on function public.export_my_data(uuid, text, text) from public, anon, authenticated;
grant execute on function public.export_my_data(uuid, text, text) to service_role;
