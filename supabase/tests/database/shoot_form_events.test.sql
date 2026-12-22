-- Order-form step tracking table: service-role only, event list enforced.
begin;
create extension if not exists pgtap;

select plan(10);

select has_table('public', 'shoot_form_events', 'table exists');

select ok(
  (select relrowsecurity from pg_class where oid = 'public.shoot_form_events'::regclass),
  'RLS is enabled'
);

select ok(not has_table_privilege('anon', 'public.shoot_form_events', 'INSERT'), 'anon cannot INSERT');
select ok(not has_table_privilege('anon', 'public.shoot_form_events', 'SELECT'), 'anon cannot SELECT');
select ok(not has_table_privilege('anon', 'public.shoot_form_events', 'UPDATE'), 'anon cannot UPDATE');
select ok(not has_table_privilege('anon', 'public.shoot_form_events', 'DELETE'), 'anon cannot DELETE');
select ok(not has_table_privilege('authenticated', 'public.shoot_form_events', 'INSERT'), 'authenticated cannot INSERT');
select ok(not has_table_privilege('authenticated', 'public.shoot_form_events', 'SELECT'), 'authenticated cannot SELECT');
select ok(
  not has_table_privilege('authenticated', 'public.shoot_form_events', 'UPDATE')
  and not has_table_privilege('authenticated', 'public.shoot_form_events', 'DELETE'),
  'authenticated cannot UPDATE or DELETE'
);

select throws_ok(
  $$insert into public.shoot_form_events (visit_id, event, signed_in, locale)
    values (gen_random_uuid(), 'hacked', false, 'de')$$,
  '23514',
  null,
  'an unknown event is rejected by the CHECK'
);

select * from finish();
rollback;
