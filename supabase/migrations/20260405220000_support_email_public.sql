-- Make support_email a public setting so it can be read without auth
-- (needed for the login page deactivated state screen)
UPDATE public.app_settings
SET is_public = true
WHERE key = 'support_email';
