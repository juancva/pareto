CREATE TRIGGER broadcast_app_settings_insert
  AFTER INSERT ON public.app_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.broadcast_app_settings_change();

COMMENT ON FUNCTION public.broadcast_app_settings_change() IS
  'Broadcasts a private Realtime event when an app setting is created or updated. Consumers: useAppSettings, useNotificationFlags and the RealtimeRefreshListener of the root layout.';
