-- Beta funnel: how many people get from the quiz to day 7, and through whose link. Ours only, no outside trackers.
-- A line holds what happened, the day, the link's code and, for people with an account, whose it is. No IP address, device or page.
-- Apply after 011_signup_attribution. Can be run twice.

create table if not exists public.funnel_events (
  id bigint generated always as identity primary key,
  event text not null check (event in ('signup', 'quiz_complete', 'plan_viewed', 'day1_active', 'day2_return', 'day7_return', 'share_clicked')),
  day date not null default (now() at time zone 'utc')::date,
  -- Deleting an account leaves the count and forgets the person.
  user_id uuid references auth.users (id) on delete set null,
  ref_code text check (ref_code ~ '^[a-z0-9][a-z0-9_-]{1,31}$')
);
-- Once per person, and a share once per person and day.
create unique index if not exists funnel_events_once on public.funnel_events (user_id, event) where event <> 'share_clicked';
create unique index if not exists funnel_events_share on public.funnel_events (user_id, day) where event = 'share_clicked';
create index if not exists funnel_events_day on public.funnel_events (day);

alter table public.funnel_events enable row level security;
drop policy if exists "own funnel events" on public.funnel_events;
drop policy if exists "still signed in" on public.funnel_events;
create policy "own funnel events" on public.funnel_events for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "still signed in" on public.funnel_events as restrictive for all to authenticated
  using ((select public.live_session()));
revoke all on public.funnel_events from public, anon, authenticated;
grant select on public.funnel_events to authenticated;
grant select on public.funnel_events to service_role;

/*
 * Writes one event; false when it doesn't count. The app also reports 'opened' (once a day) and 'logged' (the first
 * thing ticked off that day). They become day1_active, day2_return or day7_return here, or nothing: the day of
 * sign-up is day 1, in the person's own timezone.
 */
create or replace function public.log_funnel_event(p_event text, p_user uuid, p_ref text, p_timezone text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_joined timestamptz;
  v_zone text := 'UTC';
  v_day integer;
  v_event text := p_event;
  v_ref text;
begin
  if p_user is not null then
    select created_at into v_joined from public.profiles where user_id = p_user;
    if v_joined is null then return false; end if;
  end if;
  if p_event in ('opened', 'logged') then
    if p_user is null then return false; end if;
    begin
      perform now() at time zone p_timezone;
      v_zone := coalesce(p_timezone, 'UTC');
    exception when others then
      v_zone := 'UTC'; -- not a timezone
    end;
    v_day := (now() at time zone v_zone)::date - (v_joined at time zone v_zone)::date + 1;
    v_event := case
      when p_event = 'logged' and v_day = 1 then 'day1_active'
      when p_event = 'opened' and v_day = 2 then 'day2_return'
      when p_event = 'opened' and v_day = 7 then 'day7_return' end;
    if v_event is null then return false; end if;
  elsif p_event = 'signup' and (p_user is null or v_joined < now() - interval '10 minutes') then
    return false; -- signing in again is not signing up
  end if;
  v_ref := coalesce((select ref_code from public.signup_attributions where user_id = p_user), p_ref);
  insert into public.funnel_events (event, user_id, ref_code) values (v_event, p_user, v_ref) on conflict do nothing;
  return found;
end
$$;
revoke execute on function public.log_funnel_event(text, uuid, text, text) from public, anon, authenticated;
grant execute on function public.log_funnel_event(text, uuid, text, text) to service_role;

-- Accounts from before this.
insert into public.funnel_events (event, day, user_id, ref_code)
select 'signup', (p.created_at at time zone 'utc')::date, p.user_id, a.ref_code
from public.profiles p left join public.signup_attributions a using (user_id)
on conflict do nothing;

-- Daily counts (UTC days). Open them in the Supabase table editor.
create or replace view public.funnel_daily_by_ref with (security_invoker = true) as
select
  day,
  coalesce(ref_code, '(none)') as ref,
  count(*) filter (where event = 'quiz_complete') as quiz_complete,
  count(*) filter (where event = 'plan_viewed') as plan_viewed,
  count(*) filter (where event = 'signup') as signup,
  count(*) filter (where event = 'day1_active') as day1_active,
  count(*) filter (where event = 'day2_return') as day2_return,
  count(*) filter (where event = 'day7_return') as day7_return,
  count(*) filter (where event = 'share_clicked') as share_clicked
from public.funnel_events group by day, ref_code order by day desc, ref;
create or replace view public.funnel_daily with (security_invoker = true) as
select day, sum(quiz_complete)::int as quiz_complete, sum(plan_viewed)::int as plan_viewed, sum(signup)::int as signup,
  sum(day1_active)::int as day1_active, sum(day2_return)::int as day2_return, sum(day7_return)::int as day7_return,
  sum(share_clicked)::int as share_clicked
from public.funnel_daily_by_ref group by day order by day desc;
revoke all on public.funnel_daily_by_ref, public.funnel_daily from public, anon, authenticated;
grant select on public.funnel_daily_by_ref, public.funnel_daily to service_role;
