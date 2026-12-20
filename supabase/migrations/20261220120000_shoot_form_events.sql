-- Order-form funnel counting. One row = one visit reached one event.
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
