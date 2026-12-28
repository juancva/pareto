INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('files', 'files', false, 52428800, ARRAY[
    'application/pdf', 'image/jpeg', 'image/png', 'image/webp',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ]),
  ('avatars', 'avatars', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']),
  ('app-assets', 'app-assets', true, 5242880, ARRAY['image/png', 'image/jpeg', 'image/webp'])
ON CONFLICT (id) DO UPDATE
  SET file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE POLICY "Anyone can view app assets" ON storage.objects FOR SELECT
  USING (bucket_id = 'app-assets');
CREATE POLICY "Admins can upload app assets" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'app-assets' AND (SELECT public.is_admin()));
CREATE POLICY "Admins can update app assets" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'app-assets' AND (SELECT public.is_admin()))
  WITH CHECK (bucket_id = 'app-assets' AND (SELECT public.is_admin()));
CREATE POLICY "Admins can delete app assets" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'app-assets' AND (SELECT public.is_admin()));

CREATE POLICY "User or admin can list avatars" ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (SELECT public.is_active_user())
    AND ((storage.foldername(name))[1] = (SELECT public.get_my_actor_id())::text OR (SELECT public.is_admin()))
  );
CREATE POLICY "User or admin can upload avatar" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'avatars'
    AND (SELECT public.is_active_user())
    AND ((storage.foldername(name))[1] = (SELECT public.get_my_actor_id())::text OR (SELECT public.is_admin()))
  );
CREATE POLICY "User or admin can update avatar" ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (SELECT public.is_active_user())
    AND ((storage.foldername(name))[1] = (SELECT public.get_my_actor_id())::text OR (SELECT public.is_admin()))
  )
  WITH CHECK (
    bucket_id = 'avatars'
    AND (SELECT public.is_active_user())
    AND ((storage.foldername(name))[1] = (SELECT public.get_my_actor_id())::text OR (SELECT public.is_admin()))
  );
CREATE POLICY "User or admin can delete avatar" ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'avatars'
    AND (SELECT public.is_active_user())
    AND ((storage.foldername(name))[1] = (SELECT public.get_my_actor_id())::text OR (SELECT public.is_admin()))
  );

CREATE TABLE public.user_files (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid        NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  bucket       text        NOT NULL DEFAULT 'files' CONSTRAINT chk_user_files_bucket CHECK (bucket = 'files'),
  storage_path text        NOT NULL,
  file_name    text        NOT NULL,
  file_size    bigint      NOT NULL,
  mime_type    text        NOT NULL,
  is_confirmed boolean     NOT NULL DEFAULT false,
  confirmed_at timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now(),
  created_by   uuid        REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at   timestamptz NOT NULL DEFAULT now(),
  updated_by   uuid        REFERENCES public.profiles(id) ON DELETE SET NULL,
  deleted_at   timestamptz,
  deleted_by   uuid        REFERENCES public.profiles(id) ON DELETE SET NULL
);

CREATE INDEX idx_user_files_user_active ON public.user_files (user_id, created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX idx_user_files_unconfirmed ON public.user_files (created_at) WHERE is_confirmed = false;

CREATE FUNCTION public.keep_file_in_owner_folder()
RETURNS trigger
LANGUAGE plpgsql SET search_path = ''
AS $$
BEGIN
  IF starts_with(NEW.storage_path, NEW.user_id::text || '/') THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'A file row must point inside the folder of its owner'
    USING ERRCODE = '23514';
END;
$$;
COMMENT ON FUNCTION public.keep_file_in_owner_folder() IS 'A trigger and not a CHECK NOT VALID: Postgres evaluates a CHECK on every update of an old row, so one bad old row would stop the daily cleanup and the deletion of its user.';

CREATE TRIGGER keep_file_in_owner_folder BEFORE INSERT OR UPDATE OF user_id, bucket, storage_path ON public.user_files
  FOR EACH ROW EXECUTE FUNCTION public.keep_file_in_owner_folder();
CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.user_files
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.user_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_files FORCE ROW LEVEL SECURITY;
CREATE POLICY user_files_select ON public.user_files FOR SELECT TO authenticated
  USING (
    user_id = (SELECT public.get_my_actor_id())
    AND deleted_at IS NULL
    AND (SELECT public.is_active_user())
  );
GRANT SELECT ON public.user_files TO authenticated;
GRANT ALL ON public.user_files TO service_role;

CREATE POLICY files_select ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'files'
    AND (storage.foldername(name))[1] = (SELECT public.get_my_actor_id())::text
    AND (SELECT public.is_active_user())
    AND EXISTS (
      SELECT 1
      FROM public.user_files AS file
      WHERE file.bucket = 'files'
        AND file.storage_path = objects.name
        AND file.user_id = (SELECT public.get_my_actor_id())
        AND file.deleted_at IS NULL
    )
  );

CREATE FUNCTION public.create_user_file(
  p_user_id uuid,
  p_storage_path text,
  p_file_name text,
  p_file_size bigint,
  p_mime_type text
)
RETURNS json
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_file_id uuid;
BEGIN
  PERFORM public.assert_internal_role();

  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = p_user_id
      AND is_active
      AND deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'Account is deactivated' USING ERRCODE = '28000';
  END IF;

  INSERT INTO public.user_files (
    user_id, storage_path, file_name, file_size, mime_type,
    created_by, updated_by
  ) VALUES (
    p_user_id, p_storage_path, p_file_name, p_file_size, p_mime_type,
    p_user_id, p_user_id
  )
  RETURNING id INTO v_file_id;

  RETURN json_build_object('file_id', v_file_id);
END;
$$;
COMMENT ON FUNCTION public.create_user_file(uuid, text, text, bigint, text) IS 'Registers a file as pending before its upload URL exists. Only the storage-create-upload-url function calls it, after it validates the type, size, name and path.';
GRANT EXECUTE ON FUNCTION public.create_user_file(uuid, text, text, bigint, text) TO service_role;

CREATE FUNCTION public.confirm_user_file(p_file_id uuid)
RETURNS json
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_uid  uuid;
  v_file public.user_files;
BEGIN
  v_uid := public.require_active_user();

  IF p_file_id IS NULL THEN
    RAISE EXCEPTION 'file_id is required'
      USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_file
    FROM public.user_files
    WHERE id = p_file_id
      AND user_id = v_uid
      AND deleted_at IS NULL
    FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'File not found'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_file.is_confirmed THEN
    RETURN json_build_object('confirmed', true, 'was_idempotent', true);
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM storage.objects
    WHERE bucket_id = v_file.bucket
      AND name = v_file.storage_path
      AND (metadata ->> 'size')::bigint = v_file.file_size
      AND metadata ->> 'mimetype' = v_file.mime_type
  ) THEN
    RAISE EXCEPTION 'The stored object is missing or differs from the announced size or type'
      USING ERRCODE = '55000';
  END IF;

  UPDATE public.user_files
     SET is_confirmed = true,
         confirmed_at = now(),
         updated_by   = v_uid
   WHERE id = p_file_id;

  RETURN json_build_object('confirmed', true, 'was_idempotent', false);
END;
$$;
COMMENT ON FUNCTION public.confirm_user_file(uuid) IS 'Turns a pending file of the caller into a ready one. Raises 55000 while storage does not hold an object of the announced size and type. The row lock makes two calls at once wait for each other.';
GRANT EXECUTE ON FUNCTION public.confirm_user_file(uuid) TO authenticated, service_role;

CREATE FUNCTION public.soft_delete_user_file(p_file_id uuid)
RETURNS json
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_uid     uuid;
  v_bucket  text;
  v_path    text;
BEGIN
  v_uid := public.require_active_user();

  IF p_file_id IS NULL THEN
    RAISE EXCEPTION 'file_id is required'
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.user_files
     SET deleted_at = now(),
         deleted_by = v_uid,
         updated_by = v_uid
   WHERE id = p_file_id
     AND user_id = v_uid
     AND deleted_at IS NULL
     AND starts_with(storage_path, v_uid::text || '/')
  RETURNING bucket, storage_path
    INTO v_bucket, v_path;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'File not found, not owned by caller, or already deleted'
      USING ERRCODE = 'P0002';
  END IF;

  RETURN json_build_object(
    'deleted',      true,
    'bucket',       v_bucket,
    'storage_path', v_path
  );
END;
$$;
COMMENT ON FUNCTION public.soft_delete_user_file(uuid) IS 'Returns the bucket and the path so that the caller can remove the object from Storage.';
GRANT EXECUTE ON FUNCTION public.soft_delete_user_file(uuid) TO authenticated, service_role;

CREATE FUNCTION public.get_leftover_uploads()
RETURNS TABLE(bucket text, storage_path text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  PERFORM public.assert_internal_role(p_allow_direct => true);

  RETURN QUERY
  SELECT o.bucket_id, o.name
  FROM storage.objects o
  LEFT JOIN (
    SELECT f.bucket, f.storage_path, bool_or(f.deleted_at IS NULL) AS is_live
    FROM public.user_files f
    GROUP BY f.bucket, f.storage_path
  ) file ON file.bucket = o.bucket_id AND file.storage_path = o.name
  LEFT JOIN public.profiles p ON p.id = CASE
    WHEN pg_input_is_valid(split_part(o.name, '/', 1), 'uuid') THEN split_part(o.name, '/', 1)::uuid END
  WHERE (
    o.bucket_id = 'files'
    AND COALESCE(NOT file.is_live, o.created_at < now() - INTERVAL '24 hours')
  ) OR (
    o.bucket_id = 'avatars'
    AND split_part(o.name, '/', 1) ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    AND position(o.name IN COALESCE(p.avatar_url, '')) = 0
    AND o.created_at < now() - INTERVAL '24 hours'
  )
  ORDER BY o.created_at
  LIMIT 1000;
END;
$$;
COMMENT ON FUNCTION public.get_leftover_uploads() IS 'Finds expired orphan uploads and avatars no longer referenced by their app profile. Removing a login does not unreference an avatar.';
GRANT EXECUTE ON FUNCTION public.get_leftover_uploads() TO service_role;

CREATE FUNCTION public.cleanup_orphan_user_files()
RETURNS TABLE(deleted_count integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_count       int;
  v_project_url text;
  v_key         text;
BEGIN
  WITH deleted AS (
    UPDATE public.user_files uf
       SET deleted_at = pg_catalog.now(),
           deleted_by = NULL
     WHERE uf.deleted_at IS NULL
       AND uf.is_confirmed = false
       AND uf.created_at < pg_catalog.now() - INTERVAL '24 hours'
    RETURNING uf.id
  )
  SELECT pg_catalog.count(*) INTO v_count FROM deleted;

  IF EXISTS (SELECT 1 FROM public.get_leftover_uploads()) THEN
    SELECT decrypted_secret INTO v_project_url
      FROM vault.decrypted_secrets WHERE name = 'project_url';
    SELECT decrypted_secret INTO v_key
      FROM vault.decrypted_secrets WHERE name = 'secret_key';

    IF v_project_url IS NULL OR v_key IS NULL THEN
      PERFORM public.log_event(
        'error',
        'cleanup_orphan_user_files',
        'Leftover uploads stay in storage: the Vault secrets project_url and secret_key are missing'
      );
    ELSE
      PERFORM net.http_post(
        url := v_project_url || '/functions/v1/storage-remove-leftovers',
        headers := pg_catalog.jsonb_build_object(
          'Content-Type', 'application/json',
          'apikey', v_key
        ),
        timeout_milliseconds := 60000
      );
    END IF;
  END IF;

  RETURN QUERY SELECT v_count;
END;
$$;
COMMENT ON FUNCTION public.cleanup_orphan_user_files() IS 'Daily job: deletes the row of an upload that nobody confirmed in 24 hours, then asks the storage-remove-leftovers function to remove what get_leftover_uploads finds, because SQL cannot remove objects from storage.';
GRANT EXECUTE ON FUNCTION public.cleanup_orphan_user_files() TO service_role;
