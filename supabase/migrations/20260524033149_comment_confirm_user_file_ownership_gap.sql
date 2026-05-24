-- Document the entity-ownership gap in confirm_user_file. T3-5.
--
-- The function links a user_files row to an arbitrary entity (entityType, entityId)
-- but does NOT verify that the calling user owns or has write access to that entity.
-- A user who holds a valid file ID can associate that file with any entity ID they
-- know, even if they have no permission on that entity.
--
-- Current mitigation: RLS on user_files restricts which file IDs the caller can
-- see and update (authenticated users can only confirm their own files). An attacker
-- would need both a valid file ID they own AND knowledge of a target entity ID.
-- The practical blast radius is limited to mis-tagging a file to an unrelated
-- entity; data exfiltration is not possible through this path alone.
--
-- Recommended fix (deferred — requires entity-ownership API not yet in scope):
--   Before the UPDATE, query the relevant entity table for the given entityId and
--   verify auth.uid() is an owner/member, or restrict entityType to a safe allowlist
--   with per-type ownership checks.
COMMENT ON FUNCTION public.confirm_user_file(uuid, text, uuid) IS
  'Confirms a previously created user_files row by linking it to an entity. '
  'Idempotent: re-confirming the same entity returns was_idempotent=true. '
  'Consumer: packages/storage/src/file.ts (linkFile). '
  'KNOWN GAP (T3-5): does not verify caller owns the target entity; relies on '
  'RLS on user_files as the sole guard. Deferred until entity-ownership API lands.';
