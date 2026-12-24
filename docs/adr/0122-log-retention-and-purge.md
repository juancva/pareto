# Operational logs expire; audit and consent records do not

Log tables only grow, so where `pg_cron` is installed scheduled jobs delete `system_logs` and `integration_logs` after 90 days, and `analytics_events`, `email_logs` and `email_events` after 180. An invitation goes 90 days after it was answered, withdrawn or expired, because it keeps the address of someone who may have no account. `audit_logs` and `user_consents` are never purged, because they are evidence.

When an admin changes a user's email, the audit row keeps both full addresses, the only call that turns masking off: a masked address cannot show whether someone took over the account.
