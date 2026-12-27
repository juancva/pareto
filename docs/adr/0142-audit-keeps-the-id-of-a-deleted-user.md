# The audit log keeps the id of a deleted user

`audit_logs.user_id` has no foreign key, and the service role can only read and add rows there. The key cleared the id when a user was deleted, so the evidence of who did each action was lost exactly when someone would look for it. The price is that deleting a user no longer unlinks that person from their audit history: how long a fork keeps it is a decision of the fork with its lawyer, and the template sets no period.
