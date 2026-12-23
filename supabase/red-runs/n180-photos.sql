DROP POLICY "User or admin can list avatars" ON storage.objects;
CREATE POLICY "Authenticated users can view avatars" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'avatars');
