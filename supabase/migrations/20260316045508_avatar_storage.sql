-- Migration: Avatar Storage Setup
-- Purpose: Creates public 'avatars' bucket with RLS for user-owned uploads

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 5242880, '{image/jpeg,image/png,image/webp,image/gif}')
on conflict (id) do nothing;

-- Anyone can read (public bucket)
create policy "Public read access"
  on storage.objects for select
  using (bucket_id = 'avatars');

-- Users can upload to their own path prefix
create policy "User can upload own avatar"
  on storage.objects for insert
  with check (bucket_id = 'avatars' and auth.uid()::text = split_part(name, '/', 1));

-- Users can replace their own avatar
create policy "User can update own avatar"
  on storage.objects for update
  using (bucket_id = 'avatars' and auth.uid()::text = split_part(name, '/', 1));

-- Users can delete their own avatar
create policy "User can delete own avatar"
  on storage.objects for delete
  using (bucket_id = 'avatars' and auth.uid()::text = split_part(name, '/', 1));
