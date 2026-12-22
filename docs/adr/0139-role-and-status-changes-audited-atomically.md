# Role and account status changes write their audit row in the same transaction

`update_user_app_role`, `update_member_role`, `deactivate_user` and `reactivate_user` insert into `audit_logs` themselves, so the change and its record succeed or fail together. These functions can be called straight from the browser, where a separate logging call can be skipped or lost. The cost is that the row does not record the IP address, which only the web server knows.
