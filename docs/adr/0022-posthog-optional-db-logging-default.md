# Database logging is always on; PostHog is optional

Server errors, audit, analytics and integration logs go to tables in our own database, so a project keeps its records without an outside service. PostHog adds what a database cannot, such as session replay and funnels, and starts only when its key is set. There is no shared module over the two: server code that must notify a person calls `logError` with `alert: true`, and the browser, which cannot write to the log tables, reports its errors only to PostHog.
