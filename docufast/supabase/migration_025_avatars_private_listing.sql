-- Profile photos: before this, anyone (even without signing in) could list every file in the avatars
-- bucket. Now a signed-in customer can only see their own folder. Photos still show everywhere, because
-- the bucket stays public and the app uses each photo's public link.
drop policy if exists "avatars read" on storage.objects;
drop policy if exists "avatars read own" on storage.objects;
create policy "avatars read own" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
