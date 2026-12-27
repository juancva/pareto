# Sign-up does not require confirming the email

The owner did not want email confirmation to delay the first use, so `supabase/config.toml` ships `enable_confirmations = false` and the user enters the app right after sign-up. The cost is that nobody has proved they own the address. That file configures only the local project: a hosted project sets its own value, and the production block in `docs/fork-guide.md` turns confirmation on.
