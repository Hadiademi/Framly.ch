-- Budget may be left open: both null OK; any half-set or invalid pair rejected.
begin;
create extension if not exists pgtap;

select plan(6);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'c1@test.ch', extensions.crypt('pw', extensions.gen_salt('bf')),
   now(), '{"role":"client","display_name":"Client One"}', now(), now());

select lives_ok(
  $$ insert into public.shoots (client_id, title, type, brief, location_city,
                                canton, shoot_date, duration_hours,
                                budget_min_chf, budget_max_chf)
     values ('00000000-0000-0000-0000-0000000000c1', 'Open budget', 'portrait',
             'Brief that is long enough.', 'Bern', 'BE', '2027-12-02', 2,
             null, null) $$,
  'both budgets null is accepted'
);

select throws_ok(
  $$ insert into public.shoots (client_id, title, type, brief, location_city,
                                canton, shoot_date, duration_hours,
                                budget_min_chf, budget_max_chf)
     values ('00000000-0000-0000-0000-0000000000c1', 'Half', 'portrait',
             'Brief that is long enough.', 'Bern', 'BE', '2027-12-02', 2,
             500, null) $$,
  '23514', null, 'only max null is rejected'
);

select throws_ok(
  $$ insert into public.shoots (client_id, title, type, brief, location_city,
                                canton, shoot_date, duration_hours,
                                budget_min_chf, budget_max_chf)
     values ('00000000-0000-0000-0000-0000000000c1', 'Half', 'portrait',
             'Brief that is long enough.', 'Bern', 'BE', '2027-12-02', 2,
             null, 500) $$,
  '23514', null, 'only min null is rejected'
);

select throws_ok(
  $$ insert into public.shoots (client_id, title, type, brief, location_city,
                                canton, shoot_date, duration_hours,
                                budget_min_chf, budget_max_chf)
     values ('00000000-0000-0000-0000-0000000000c1', 'Zero', 'portrait',
             'Brief that is long enough.', 'Bern', 'BE', '2027-12-02', 2,
             0, 500) $$,
  '23514', null, 'min 0 is rejected'
);

select throws_ok(
  $$ insert into public.shoots (client_id, title, type, brief, location_city,
                                canton, shoot_date, duration_hours,
                                budget_min_chf, budget_max_chf)
     values ('00000000-0000-0000-0000-0000000000c1', 'Inverted', 'portrait',
             'Brief that is long enough.', 'Bern', 'BE', '2027-12-02', 2,
             900, 500) $$,
  '23514', null, 'max below min is rejected'
);

select throws_ok(
  $$ insert into public.shoots (client_id, title, type, brief, location_city,
                                canton, shoot_date, duration_hours,
                                budget_min_chf, budget_max_chf)
     values ('00000000-0000-0000-0000-0000000000c1', 'Rich', 'portrait',
             'Brief that is long enough.', 'Bern', 'BE', '2027-12-02', 2,
             500, 1000001) $$,
  '23514', null, 'max above 1000000 is rejected'
);

select * from finish();
rollback;
