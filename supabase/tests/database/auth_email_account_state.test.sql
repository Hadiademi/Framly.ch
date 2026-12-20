-- 20261220140000_auth_email_account_state.sql: account state of an email for
-- the order-form code step. Service role only (account enumeration).
begin;
create extension if not exists pgtap;

select plan(8);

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

select * from finish();
rollback;
