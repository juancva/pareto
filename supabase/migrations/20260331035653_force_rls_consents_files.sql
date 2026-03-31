-- Force RLS on tables that were missed during initial setup.
-- Without FORCE, the table owner (postgres superuser) bypasses all RLS policies.

ALTER TABLE public.user_consents FORCE ROW LEVEL SECURITY;
ALTER TABLE public.user_files FORCE ROW LEVEL SECURITY;
