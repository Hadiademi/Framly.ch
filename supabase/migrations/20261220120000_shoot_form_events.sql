-- Order-form funnel counting. One row = one visit reached one event.
-- The admin dashboard reads it through admin_shoot_form_funnel() below.
-- Written only by the service role (src/lib/actions/shoot-form-tracking.ts);
-- RLS is on with no policies and anon/authenticated get no privileges at all.
-- No personal data: visit_id is a random per-browser-session uuid, no IP stored.
-- Rows older than 180 days are purged by the lifecycle cron.
create table public.shoot_form_events (
  id bigint generated always as identity primary key,
  visit_id uuid not null,
  event text not null check (event in (
    'step_1','step_2','step_3','account','code_sent','code_ok','password','published'
  )),
  signed_in boolean not null,
  locale text not null check (locale in ('de','fr','en')),
  created_at timestamptz not null default now()
);

create index shoot_form_events_created_at_idx
  on public.shoot_form_events (created_at);

alter table public.shoot_form_events enable row level security;

revoke all on public.shoot_form_events from anon, authenticated;

-- The funnel the admin dashboard shows, counted in the database: the page
-- once read the raw rows, and PostgREST caps every response at max_rows
-- (1000), so the numbers went silently wrong as traffic grew.
--
-- Distinct visits per event since p_since. Each visit is classified once, over
-- all of its rows: a visitor if any row was written without a session, else a
-- signed-in client. (A visitor who signs up with the email code writes its
-- later events signed in; per row, "code_ok" and "published" would never
-- count as a visitor.) Events without rows are left out; the page fills in
-- zeros in funnel order.
--
-- Service role only (the admin page reads it through createAdminClient);
-- business numbers are not for the public key.
create or replace function public.admin_shoot_form_funnel(p_since timestamptz)
returns table (event text, visitors integer, clients integer)
language sql
stable
security definer
set search_path = ''
as $$
  with in_window as (
    select e.visit_id, e.event
    from public.shoot_form_events e
    where e.created_at >= p_since
  ),
  visit_kind as (
    select e.visit_id, bool_or(not e.signed_in) as is_visitor
    from public.shoot_form_events e
    where e.visit_id in (select w.visit_id from in_window w)
    group by e.visit_id
  )
  select w.event,
         (count(distinct w.visit_id) filter (where k.is_visitor))::integer,
         (count(distinct w.visit_id) filter (where not k.is_visitor))::integer
  from in_window w
  join visit_kind k on k.visit_id = w.visit_id
  group by w.event
$$;

-- Supabase's default ACL grants EXECUTE on new functions to anon and
-- authenticated explicitly, so revoking from public alone is not enough.
revoke execute on function public.admin_shoot_form_funnel(timestamptz) from public, anon, authenticated;
grant execute on function public.admin_shoot_form_funnel(timestamptz) to service_role;
