# Supabase Auth emails go through the Send Email Hook

The Edge Function `send-email-hook` renders and sends the auth emails, because the static templates over SMTP lacked the brand, linked to the wrong host and could not be captured locally with the rest. When a send fails it returns an error, so the user sees the failure instead of waiting for an email that never comes. The logo is a fixed PNG in a public bucket, because an email needs a public URL that does not depend on the web app being deployed.
