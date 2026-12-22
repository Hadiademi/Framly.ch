-- Removing an image from the app did not remove its file. Postgres applies the
-- SELECT policies to a DELETE as well, and storage.objects had a DELETE policy
-- for the user's own folder but no SELECT policy. The storage API therefore
-- found nothing to delete and still answered with success.
--
-- Owners may now see (and so delete) the files in their own <uid>/ folder.
-- Nothing else opens up: anonymous visitors and other users still list
-- nothing, there is still no UPDATE policy, and chat photos keep their own
-- rules. shoot-refs is included for uploads whose shoot_images row was never
-- written; its existing policy only covers files that have one.
create policy "storage_select_own_folder" on storage.objects
  for select to authenticated using (
    bucket_id in ('avatars', 'portfolio', 'shoot-refs')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
