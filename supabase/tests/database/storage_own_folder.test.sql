-- 20261222120000_storage_select_own_folder.sql: a DELETE only reaches rows the
-- user can also SELECT, and the storage API answers a delete that matched
-- nothing with success. So the owner must see the files in their own folder,
-- or removed photos stay online. Nobody else may see or delete them.
begin;
create extension if not exists pgtap;

select plan(10);

insert into auth.users (id, instance_id, aud, role, email, encrypted_password,
                        email_confirmed_at, raw_user_meta_data, created_at, updated_at)
values
  ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'sto1@test.ch', extensions.crypt('pw', extensions.gen_salt('bf')),
   now(), '{"role":"photographer","display_name":"Folder Owner"}', now(), now()),
  ('00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'sto2@test.ch', extensions.crypt('pw', extensions.gen_salt('bf')),
   now(), '{"role":"photographer","display_name":"Someone Else"}', now(), now());

insert into storage.objects (bucket_id, name) values
  ('portfolio', '00000000-0000-0000-0000-0000000000c1/one.jpg'),
  ('portfolio', '00000000-0000-0000-0000-0000000000c1/cover/two.jpg'),
  ('avatars', '00000000-0000-0000-0000-0000000000c1/me.jpg'),
  -- an upload whose shoot_images row was never written (rolled back)
  ('shoot-refs', '00000000-0000-0000-0000-0000000000c1/shoot/ref.jpg'),
  ('portfolio', '00000000-0000-0000-0000-0000000000c2/theirs.jpg'),
  ('message-images', '00000000-0000-0000-0000-0000000000c1/chat.jpg');

-- The storage API deletes through this switch; a plain SQL delete is refused.
set local storage.allow_delete_query = 'true';

-- ── strangers ────────────────────────────────────────────────────────
set local role anon;
set local request.jwt.claims to '';
select is(
  (select count(*)::int from storage.objects where name like '00000000-0000-0000-0000-0000000000c_/%'),
  0, 'a visitor lists no files'
);

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c2","role":"authenticated"}';
select is(
  (select count(*)::int from storage.objects where name like '00000000-0000-0000-0000-0000000000c1/%'),
  0, 'another user sees none of the owner''s files'
);
delete from storage.objects where name like '00000000-0000-0000-0000-0000000000c1/%';
reset role;
select is(
  (select count(*)::int from storage.objects where name like '00000000-0000-0000-0000-0000000000c1/%'),
  5, 'another user deletes none of the owner''s files'
);

-- ── the owner ────────────────────────────────────────────────────────
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}';
select is(
  (select count(*)::int from storage.objects where bucket_id = 'portfolio'),
  2, 'the owner sees their portfolio and cover files, nobody else''s'
);
select is(
  (select count(*)::int from storage.objects where bucket_id = 'message-images'),
  0, 'chat photos are not covered (their own policies decide)'
);
update storage.objects set name = '00000000-0000-0000-0000-0000000000c1/renamed.jpg'
  where name = '00000000-0000-0000-0000-0000000000c1/one.jpg';
select is(
  (select count(*)::int from storage.objects where name like '%/renamed.jpg'),
  0, 'seeing a file does not allow renaming or overwriting it'
);
delete from storage.objects
  where name in ('00000000-0000-0000-0000-0000000000c1/one.jpg',
                 '00000000-0000-0000-0000-0000000000c1/cover/two.jpg',
                 '00000000-0000-0000-0000-0000000000c1/me.jpg',
                 '00000000-0000-0000-0000-0000000000c1/shoot/ref.jpg',
                 '00000000-0000-0000-0000-0000000000c2/theirs.jpg');
reset role;

select is(
  (select count(*)::int from storage.objects
    where bucket_id = 'portfolio' and name like '00000000-0000-0000-0000-0000000000c1/%'),
  0, 'the owner''s portfolio and cover files are really gone'
);
select is(
  (select count(*)::int from storage.objects
    where bucket_id = 'avatars' and name like '00000000-0000-0000-0000-0000000000c1/%'),
  0, 'the owner''s avatar file is really gone'
);
select is(
  (select count(*)::int from storage.objects
    where bucket_id = 'shoot-refs' and name like '00000000-0000-0000-0000-0000000000c1/%'),
  0, 'the owner''s rolled-back order photo is really gone'
);
select is(
  (select count(*)::int from storage.objects where name = '00000000-0000-0000-0000-0000000000c2/theirs.jpg'),
  1, 'the owner cannot delete another user''s file'
);

select * from finish();
rollback;
