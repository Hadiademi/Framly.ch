-- admin_shoot_form_funnel(since): the order-form funnel the admin dashboard
-- shows (20261220120000_shoot_form_events.sql). Distinct visits per event,
-- each visit classified ONCE: a visitor if any of its rows was written
-- without a session, else a signed-in client. A visitor who signs up with
-- the email code writes its later events signed in and must still count as
-- a visitor in every event, including "published".
begin;
create extension if not exists pgtap;

select plan(16);

-- Only this test's rows (rolled back at the end).
delete from public.shoot_form_events;

insert into public.shoot_form_events (visit_id, event, signed_in, locale, created_at)
values
  -- Visitor who signed up with the code and published: signed_in flips.
  ('00000000-0000-0000-0000-00000000f001', 'step_1',    false, 'de', now() - interval '1 hour'),
  ('00000000-0000-0000-0000-00000000f001', 'code_ok',   true,  'de', now() - interval '50 minutes'),
  ('00000000-0000-0000-0000-00000000f001', 'published', true,  'de', now() - interval '45 minutes'),
  -- Signed-in client from the start.
  ('00000000-0000-0000-0000-00000000f002', 'step_1',    true,  'fr', now() - interval '2 hours'),
  ('00000000-0000-0000-0000-00000000f002', 'published', true,  'fr', now() - interval '2 hours'),
  -- A visitor whose step_1 was written twice: still one visit.
  ('00000000-0000-0000-0000-00000000f003', 'step_1',    false, 'en', now() - interval '3 hours'),
  ('00000000-0000-0000-0000-00000000f003', 'step_1',    false, 'en', now() - interval '3 hours'),
  -- A visit that started 10 days ago as a visitor and published today:
  -- outside the 7-day window only its old row lies, so it counts in the
  -- 7-day "published" row, and still as a visitor.
  ('00000000-0000-0000-0000-00000000f004', 'step_1',    false, 'de', now() - interval '10 days'),
  ('00000000-0000-0000-0000-00000000f004', 'published', true,  'de', now() - interval '1 hour'),
  -- 40 days old: outside both windows.
  ('00000000-0000-0000-0000-00000000f005', 'step_1',    false, 'de', now() - interval '40 days');

create temp table f7 as
  select * from public.admin_shoot_form_funnel(now() - interval '7 days');
create temp table f30 as
  select * from public.admin_shoot_form_funnel(now() - interval '30 days');

select is(
  (select visitors from f7 where event = 'published'),
  2,
  '7 days: a visitor who signed up with the code still counts as a visitor in "published"'
);
select is(
  (select clients from f7 where event = 'published'),
  1,
  '7 days: the client signed in from the start counts as a client in "published"'
);
select is(
  (select visitors from f7 where event = 'code_ok'),
  1,
  '7 days: code_ok written signed in counts as a visitor'
);
select is(
  (select clients from f7 where event = 'code_ok'),
  0,
  '7 days: no client in code_ok'
);
select is(
  (select visitors from f7 where event = 'step_1'),
  2,
  '7 days: visitors in step_1 (a repeated row counts once; rows before the window are out)'
);
select is(
  (select clients from f7 where event = 'step_1'),
  1,
  '7 days: clients in step_1'
);
select is(
  (select visitors from f30 where event = 'step_1'),
  3,
  '30 days: the 10-day-old step_1 is in, the 40-day-old one is not'
);
select is(
  (select count(*)::int from f7 where event = 'step_2'),
  0,
  'an event without rows in the window is not returned (the page fills in zeros)'
);
select is(
  (select pg_typeof(visitors)::text from f7 limit 1),
  'integer',
  'counts are integers'
);

-- Privileges: service role only, like every admin_* function.
select ok(
  not has_function_privilege('anon', 'public.admin_shoot_form_funnel(timestamptz)', 'EXECUTE'),
  'anon cannot execute'
);
select ok(
  not has_function_privilege('authenticated', 'public.admin_shoot_form_funnel(timestamptz)', 'EXECUTE'),
  'authenticated cannot execute'
);
select ok(
  has_function_privilege('service_role', 'public.admin_shoot_form_funnel(timestamptz)', 'EXECUTE'),
  'service_role can execute'
);
select ok(
  (select prosecdef from pg_proc where oid = 'public.admin_shoot_form_funnel(timestamptz)'::regprocedure),
  'runs as security definer'
);
select is(
  (select provolatile::text from pg_proc where oid = 'public.admin_shoot_form_funnel(timestamptz)'::regprocedure),
  's',
  'is stable'
);
select is(
  (select proconfig from pg_proc where oid = 'public.admin_shoot_form_funnel(timestamptz)'::regprocedure),
  array['search_path=""'],
  'search_path is pinned to empty'
);

-- The service role (how the admin page calls it) gets the same answer.
set local role service_role;
select is(
  (select visitors from public.admin_shoot_form_funnel(now() - interval '7 days') where event = 'published'),
  2,
  'service_role reads the funnel'
);
reset role;

select * from finish();
rollback;
