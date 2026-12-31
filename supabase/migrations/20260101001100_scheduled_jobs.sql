SELECT cron.schedule('purge-system-logs', '0 3 * * *', 'SELECT public.purge_system_logs()');
SELECT cron.schedule('purge-email-logs', '30 3 * * *', 'SELECT public.purge_email_logs()');
SELECT cron.schedule('purge-email-events', '40 3 * * *', 'SELECT public.purge_email_events()');
SELECT cron.schedule('cleanup-orphan-user-files', '50 3 * * *', 'SELECT public.cleanup_orphan_user_files()');
SELECT cron.schedule('purge-organization-invitations', '0 4 * * *', 'SELECT public.purge_organization_invitations()');
SELECT cron.schedule('purge-app-invitations', '10 4 * * *', 'SELECT public.purge_app_invitations()');
