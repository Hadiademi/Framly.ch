-- The hour a shoot begins: the client may set and change it, nobody has to,
-- and a photographer who has offered hears about a new hour.
begin;
create extension if not exists pgtap;

select plan(6);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'st-client@test.ch', extensions.crypt('pw', extensions.gen_salt('bf')),
   now(), '{"role":"client","display_name":"ST Client"}', now(), now()),
  ('00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'st-photog@test.ch', extensions.crypt('pw', extensions.gen_salt('bf')),
   now(), '{"role":"photographer","display_name":"ST Photographer"}', now(), now());

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000f1","role":"authenticated"}';

select lives_ok(
  $$insert into public.shoots (client_id, title, type, brief, location_city, canton,
                               shoot_date, duration_hours, start_time)
    values ('00000000-0000-0000-0000-0000000000f1', 'With hour', 'portrait',
            'Brief that is long enough.', 'Bern', 'BE', current_date + 30, 2, '17:30')$$,
  'a client can post a shoot with an hour');
select lives_ok(
  $$insert into public.shoots (client_id, title, type, brief, location_city, canton,
                               shoot_date, duration_hours)
    values ('00000000-0000-0000-0000-0000000000f1', 'Without hour', 'portrait',
            'Brief that is long enough.', 'Bern', 'BE', current_date + 30, 2)$$,
  'and without one');
select is((select start_time::text from public.shoots where title = 'With hour'), '17:30:00',
  'the hour is stored');

reset role;
insert into public.bids (shoot_id, photographer_id, amount_chf, message)
select id, '00000000-0000-0000-0000-0000000000f2', 900, 'I would love to do this.'
from public.shoots where title = 'With hour';

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000f1","role":"authenticated"}';
select lives_ok(
  $$update public.shoots set start_time = '08:15' where title = 'With hour'$$,
  'the client can change the hour');
reset role;

select is((select start_time::text from public.shoots where title = 'With hour'), '08:15:00',
  'the new hour is stored');
select is(
  (select count(*)::int from public.notifications
   where user_id = '00000000-0000-0000-0000-0000000000f2' and type = 'shoot_updated'),
  1, 'the photographer who has offered hears about it');

select * from finish();
rollback;
