-- Self-service account deactivation removed from the boilerplate UI.
-- The admin-side deactivate_user() RPC remains. This function is no longer called.
DROP FUNCTION IF EXISTS deactivate_my_account();
