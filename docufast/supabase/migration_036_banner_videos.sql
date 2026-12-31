-- Banner videos: short muted clips that play on the customer home banner.
alter table public.banners add column if not exists video_url text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('banner-videos', 'banner-videos', true, 10485760, array['video/mp4','video/webm'])
on conflict (id) do update set public = true, file_size_limit = 10485760, allowed_mime_types = array['video/mp4','video/webm'];

drop policy if exists "banner-videos read" on storage.objects;
create policy "banner-videos read" on storage.objects for select using (bucket_id = 'banner-videos');
drop policy if exists "banner-videos admin write" on storage.objects;
create policy "banner-videos admin write" on storage.objects for all
  using (bucket_id = 'banner-videos' and public.is_admin())
  with check (bucket_id = 'banner-videos' and public.is_admin());
