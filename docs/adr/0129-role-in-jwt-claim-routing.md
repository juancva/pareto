# The app role in the token only speeds up routing

A Custom Access Token hook adds `app_role` to the token, so the proxy and the login paths choose the destination without waiting for the database. The claim can be out of date, so it never grants access: `requireRole` and row level security decide.

When the claim is missing the proxy lets the request to `/admin` through and `requireRole` reads the role from the database. Only an explicit non-admin claim is redirected early.
