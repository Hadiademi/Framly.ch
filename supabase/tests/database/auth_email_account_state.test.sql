-- 20261220140000_auth_email_account_state.sql: account state of an email for
-- the order-form code step. Service role only (account enumeration).
begin;
create extension if not exists pgtap;

select plan(13);

select is(
  (select count(*)::int from public.auth_email_account_state('nobody-here@example.invalid')),
  0,
  'unknown email: no row'
);

-- Seeded confirmed user, looked up in upper case with spaces around it.
select is(
  (select count(*)::int from public.auth_email_account_state('  LENA@EXAMPLE.CH ')),
  1,
  'seeded user found case- and space-insensitively'
);
select ok(
  (select confirmed from public.auth_email_account_state('LENA@EXAMPLE.CH')),
  'seeded user is confirmed'
);
select is(
  (select needs_password from public.auth_email_account_state('lena@example.ch')),
  false,
  'seeded user is not flagged'
);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-0000000000e1', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'unconfirmed-state@test.ch',
   extensions.crypt('pw', extensions.gen_salt('bf')), null,
   '{"role":"client","display_name":"Unbestätigt"}', now(), now());

select is(
  (select user_id from public.auth_email_account_state('Unconfirmed-State@Test.ch')),
  '00000000-0000-0000-0000-0000000000e1'::uuid,
  'unconfirmed user: its id is returned'
);
select is(
  (select confirmed from public.auth_email_account_state('unconfirmed-state@test.ch')),
  false,
  'unconfirmed user: confirmed = false'
);

-- The flag is read from app_metadata only (users can write user_metadata).
insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
                        created_at, updated_at)
values
  ('00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'flagged-state@test.ch',
   extensions.crypt('pw', extensions.gen_salt('bf')), null,
   '{"provider":"email","providers":["email"],"needs_password":true}',
   '{"role":"client","display_name":"Markiert"}', now(), now()),
  ('00000000-0000-0000-0000-0000000000e3', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'user-meta-flag@test.ch',
   extensions.crypt('pw', extensions.gen_salt('bf')), null,
   '{"provider":"email","providers":["email"]}',
   '{"role":"client","display_name":"Selbst","needs_password":true}', now(), now());

select is(
  (select needs_password from public.auth_email_account_state('Flagged-State@test.ch')),
  true,
  'flagged unconfirmed user: needs_password = true'
);
select is(
  (select needs_password from public.auth_email_account_state('user-meta-flag@test.ch')),
  false,
  'a flag in user_metadata does not count'
);

select ok(
  not has_function_privilege('anon', 'public.auth_email_account_state(text)', 'EXECUTE'),
  'anon cannot execute'
);
select ok(
  not has_function_privilege('authenticated', 'public.auth_email_account_state(text)', 'EXECUTE'),
  'authenticated cannot execute'
);
select ok(
  (select prosecdef from pg_proc where oid = 'public.auth_email_account_state(text)'::regprocedure),
  'runs as security definer'
);
select ok(
  has_function_privilege('service_role', 'public.auth_email_account_state(text)', 'EXECUTE'),
  'service_role can execute'
);
select is(
  (select proconfig from pg_proc where oid = 'public.auth_email_account_state(text)'::regprocedure),
  array['search_path=""'],
  'search_path is pinned to empty'
);

select * from finish();
rollback;
