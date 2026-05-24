-- Force RLS on tables that have policies but did not have FORCE ROW LEVEL SECURITY
-- enabled. Without FORCE, table owners (postgres role, service_role equivalent)
-- can bypass RLS. Enabling FORCE ensures all roles including postgres obey
-- the declared policies. T2-9 security finding.
ALTER TABLE public.legal_pages FORCE ROW LEVEL SECURITY;
ALTER TABLE public.user_activity FORCE ROW LEVEL SECURITY;
