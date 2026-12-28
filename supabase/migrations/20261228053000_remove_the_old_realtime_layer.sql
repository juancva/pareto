DROP TRIGGER broadcast_admin_users_change ON public.profiles;
DROP TRIGGER broadcast_profile_update ON public.profiles;
DROP TRIGGER broadcast_colleague_change ON public.profiles;
DROP TRIGGER broadcast_app_settings_insert ON public.app_settings;
DROP TRIGGER broadcast_app_settings_update ON public.app_settings;
DROP TRIGGER broadcast_audit_log_insert ON public.audit_logs;
DROP TRIGGER broadcast_legal_pages_change ON public.legal_pages;
DROP TRIGGER broadcast_organization_change ON public.organizations;
DROP TRIGGER broadcast_organization_change ON public.organization_members;
DROP TRIGGER broadcast_organization_change ON public.organization_invitations;

DROP FUNCTION public.broadcast_admin_users_change();
DROP FUNCTION public.broadcast_profile_change();
DROP FUNCTION public.broadcast_colleague_change();
DROP FUNCTION public.broadcast_app_settings_change();
DROP FUNCTION public.broadcast_audit_log_insert();
DROP FUNCTION public.broadcast_legal_pages_change();
DROP FUNCTION public.broadcast_organization_change();

DROP POLICY "Admin realtime topics" ON realtime.messages;
DROP POLICY "App settings topic all authenticated" ON realtime.messages;
DROP POLICY "App settings topic anon" ON realtime.messages;
DROP POLICY "Legal pages topic public" ON realtime.messages;
