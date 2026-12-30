DELETE FROM public.app_settings WHERE key IN ('app_name', 'support_email', 'postal_address');

ALTER TABLE public.app_settings DROP CONSTRAINT app_settings_app_name_length;
