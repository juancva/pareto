-- replaces broadcast_app_settings_change from 20260612024824_squashed_baseline.sql
CREATE OR REPLACE FUNCTION public.broadcast_app_settings_change() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
BEGIN
  PERFORM realtime.send(
    jsonb_build_object(
      'event', 'settings_changed',
      'updated_at', NEW.updated_at
    ),
    'settings_changed',
    'app-settings-updates',
    true
  );
  RETURN NEW;
END;
$$;
