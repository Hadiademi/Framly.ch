-- 20261224150000_my_offered_shoots.sql: a photographer keeps reading what their
-- own offers were for, and nothing else about a shoot that went to someone else.
begin;
create extension if not exists pgtap;

select plan(9);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, raw_user_meta_data, created_at, updated_at)
select ('00000000-0000-0000-0000-0000000002' || k)::uuid, '00000000-0000-0000-0000-000000000000',
       'authenticated', 'authenticated', 'mos-' || k || '@test.ch',
       extensions.crypt('pw', extensions.gen_salt('bf')), now(),
       json_build_object('role', r, 'display_name', 'MOS ' || k)::jsonb, now(), now()
from (values ('c1', 'client'), ('f1', 'photographer'), ('f2', 'photographer'),
             ('f3', 'photographer')) as v(k, r);

insert into public.shoots (id, client_id, title, type, discipline, brief, location_city, canton,
                           shoot_date, duration_hours, budget_min_chf, budget_max_chf)
select ('10000000-0000-0000-0000-0000000002' || k)::uuid,
       '00000000-0000-0000-0000-0000000002c1', 'MOS ' || k, 'portrait', 'photo',
       'Brief long enough for the checks.', 'Bern', 'BE', current_date + d, 2, 300, 600
from (values ('a1', 20), ('a2', 21)) as v(k, d);

-- f1 wins a1, f2 loses it; both offered on a2 as well. f3 never offered.
insert into public.bids (id, shoot_id, photographer_id, amount_chf, message)
select ('20000000-0000-0000-0000-0000000002' || k)::uuid,
       ('10000000-0000-0000-0000-0000000002' || s)::uuid,
       ('00000000-0000-0000-0000-0000000002' || f)::uuid, 400, 'An offer for the checks.'
from (values ('b1', 'a1', 'f1'), ('b2', 'a1', 'f2'), ('b3', 'a2', 'f2')) as v(k, s, f);

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000002c1","role":"authenticated"}';
select lives_ok(
  $$select public.accept_bid('20000000-0000-0000-0000-0000000002b1')$$, 'the client books f1'
);

set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000002f2","role":"authenticated"}';
select is_empty(
  $$select id from public.shoots where title = 'MOS a1'$$,
  'the shoot itself is closed to the one who was not chosen'
);
select set_eq(
  $$select title, location_city, shoot_date from public.my_offered_shoots()$$,
  $$values ('MOS a1', 'Bern', current_date + 20), ('MOS a2', 'Bern', current_date + 21)$$,
  'they still read what their offers were for'
);

-- Withdrawn counts like declined.
update public.bids set status = 'withdrawn' where id = '20000000-0000-0000-0000-0000000002b3';
select is(
  (select count(*) from public.my_offered_shoots()), 2::bigint, 'an offer taken back stays readable'
);

set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000002f3","role":"authenticated"}';
select is_empty(
  $$select * from public.my_offered_shoots()$$, 'who never offered gets nothing'
);

-- Taken down by Framly: hidden from those who offered, too.
reset role;
update public.shoots set is_suspended = true where title = 'MOS a1';
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000002f2","role":"authenticated"}';
select results_eq(
  $$select title from public.my_offered_shoots()$$, $$values ('MOS a2')$$, 'a suspended shoot stays hidden'
);

reset role;
select ok(
  not has_function_privilege('anon', 'public.my_offered_shoots()', 'execute'),
  'visitors cannot call it'
);
select ok(
  not has_function_privilege('public', 'public.my_offered_shoots()', 'execute'),
  'nor anyone the app roles do not cover'
);
select ok(
  has_function_privilege('authenticated', 'public.my_offered_shoots()', 'execute'),
  'signed-in users can'
);

select * from finish();
rollback;
