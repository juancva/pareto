# The app role in the token only speeds up routing

A Custom Access Token hook adds `app_role` to the token, so the proxy and the login paths choose the destination without waiting for the database. The claim can be out of date, so it never grants access: `requireRole` and row level security decide.

Known limit: the proxy treats a missing claim as "not admin", so without the claim a real admin is redirected away from `/admin`.
