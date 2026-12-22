-- WHY: pg_dump drops these revokes on every squash, so re-apply this file after one.
REVOKE EXECUTE ON FUNCTION public.auto_create_profile() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.broadcast_admin_users_change() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.broadcast_app_settings_change() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.broadcast_audit_log_insert() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.broadcast_legal_pages_change() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.broadcast_profile_change() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.enforce_append_only() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.protect_profile_fields() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.set_audit_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.assert_internal_role(p_allow_direct boolean) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.is_last_active_admin(p_user_id uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.is_valid_entity_type(p_value text) FROM PUBLIC, anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.has_welcome_email(p_user_id uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.get_security_definer_grants() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.record_email_event(p_svix_id text, p_email_id text, p_event_type text, p_occurred_at timestamp with time zone, p_payload jsonb) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.cleanup_orphan_user_files() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.get_alert_email() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.get_email_delivery_status(p_email_id text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.get_notification_flag(p_key text) FROM PUBLIC, anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;
REVOKE EXECUTE ON FUNCTION public.is_org_admin(p_org_id uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_org_admin(p_org_id uuid) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.get_my_organization_id() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_organization_id() TO authenticated;

REVOKE EXECUTE ON FUNCTION public.admin_update_user_profile(p_user_id uuid, p_first_name text, p_last_name text, p_avatar_url text, p_clear_avatar boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_user_profile(p_user_id uuid, p_first_name text, p_last_name text, p_avatar_url text, p_clear_avatar boolean) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.update_user_app_role(p_user_id uuid, p_new_role text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_user_app_role(p_user_id uuid, p_new_role text) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.update_member_role(p_user_id uuid, p_new_role text, p_org_id uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_member_role(p_user_id uuid, p_new_role text, p_org_id uuid) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.deactivate_user(p_user_id uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.deactivate_user(p_user_id uuid) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.reactivate_user(p_user_id uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reactivate_user(p_user_id uuid) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.upsert_app_setting(p_key text, p_value jsonb, p_description text, p_value_type text, p_is_public boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.upsert_app_setting(p_key text, p_value jsonb, p_description text, p_value_type text, p_is_public boolean) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.update_notification_flag(p_key text, p_value boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_notification_flag(p_key text, p_value boolean) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.get_admin_users(p_page integer, p_page_size integer, p_search text, p_role text, p_status text, p_sort_by text, p_sort_dir text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_admin_users(p_page integer, p_page_size integer, p_search text, p_role text, p_status text, p_sort_by text, p_sort_dir text) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.get_admin_audit_logs(p_cursor text, p_page_size integer, p_search text, p_user_id uuid, p_action text, p_entity_type text, p_date_from timestamp with time zone, p_date_to timestamp with time zone) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_admin_audit_logs(p_cursor text, p_page_size integer, p_search text, p_user_id uuid, p_action text, p_entity_type text, p_date_from timestamp with time zone, p_date_to timestamp with time zone) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.get_app_settings() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_app_settings() TO authenticated;
REVOKE EXECUTE ON FUNCTION public.get_organization_members(p_org_id uuid, p_page integer, p_page_size integer, p_search text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_organization_members(p_org_id uuid, p_page integer, p_page_size integer, p_search text) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.get_my_profile() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_profile() TO authenticated;
REVOKE EXECUTE ON FUNCTION public.update_my_profile(p_first_name text, p_last_name text, p_avatar_url text, p_timezone text, p_theme_preference text, p_clear_first_name boolean, p_clear_last_name boolean, p_clear_avatar_url boolean, p_clear_timezone boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_my_profile(p_first_name text, p_last_name text, p_avatar_url text, p_timezone text, p_theme_preference text, p_clear_first_name boolean, p_clear_last_name boolean, p_clear_avatar_url boolean, p_clear_timezone boolean) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.update_my_organization_name(p_name text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_my_organization_name(p_name text) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.touch_user_activity() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.touch_user_activity() TO authenticated;
REVOKE EXECUTE ON FUNCTION public.record_consent(p_document_type text, p_document_version text, p_ip_address inet, p_user_agent text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_consent(p_document_type text, p_document_version text, p_ip_address inet, p_user_agent text) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.check_user_consent(p_document_type text, p_document_version text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.check_user_consent(p_document_type text, p_document_version text) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.get_notification_flags() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_notification_flags() TO authenticated;

REVOKE EXECUTE ON FUNCTION public.create_user_file(p_bucket text, p_storage_path text, p_file_name text, p_file_size bigint, p_mime_type text, p_entity_type text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_user_file(p_bucket text, p_storage_path text, p_file_name text, p_file_size bigint, p_mime_type text, p_entity_type text) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.confirm_user_file(p_file_id uuid, p_entity_type text, p_entity_id uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_user_file(p_file_id uuid, p_entity_type text, p_entity_id uuid) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.soft_delete_user_file(p_file_id uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.soft_delete_user_file(p_file_id uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.purge_system_logs()      FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_system_logs()      TO service_role;
REVOKE ALL ON FUNCTION public.purge_integration_logs() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_integration_logs() TO service_role;
REVOKE ALL ON FUNCTION public.purge_analytics_events() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_analytics_events() TO service_role;
REVOKE ALL ON FUNCTION public.purge_email_logs()       FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_email_logs()       TO service_role;
REVOKE ALL ON FUNCTION public.purge_email_events()     FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_email_events()     TO service_role;
