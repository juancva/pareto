# API Null Response Pattern

Return HTTP 200 with a null body for optional lookups that find no data. Reserve 404 for truly missing required resources or invalid routes.

## Why

Mobile apps (FlutterFlow, React Native) and many frontend frameworks treat 404 as an error, triggering error toasts, error screens, or catch blocks. When an endpoint performs an optional lookup (e.g., "get latest evaluation session for this provider+dependent pair"), a 404 forces the client to distinguish "route does not exist" from "no data yet." Returning 200 + null lets the client handle "no data" as a normal UI state: empty state, CTA to create, or silent skip.

## Use 200 + null

- Optional lookups: "does this entity exist?", "get the latest X for Y"
- Search results with 0 matches (return 200 + empty array `[]`)
- "Check if user has X" type endpoints
- Suggestion endpoints: "get rebook suggestion" (may have no suggestion)

```xs
// BAD -- triggers error handler in mobile app
precondition ($eval_session != null) {
  error_type = "notfound"
  error = "No evaluation session found for this provider and dependent."
}

// GOOD -- client renders empty state naturally
response = $eval_session  // null when no match found
```

```typescript
// BAD -- Next.js/Supabase Edge Function
if (!data) {
  return new Response(null, { status: 404 });
}

// GOOD
return NextResponse.json(data); // data is null, status 200
```

## Use 404

- Required entity access: `GET /sessions/:id` where the session MUST exist (user navigated to it, it was linked)
- Route not found: invalid URL path, non-existent API group
- Resource that was deleted and should no longer be accessible

```xs
// CORRECT use of 404 -- session ID was provided, it must exist
db.get sessions $input.session_id as $session
precondition ($session != null) {
  error_type = "notfound"
  error = "Session not found."
}
```

## Decision guide

| Scenario | Response | Why |
|----------|----------|-----|
| GET /sessions/:id (by ID) | 404 if missing | Caller has the ID, expects it to exist |
| GET /sessions/latest?provider=X&dependent=Y | 200 + null | Optional lookup, may legitimately not exist |
| GET /suggestions/rebook | 200 + null | Suggestion may not apply |
| GET /search?q=xyz (0 results) | 200 + [] | Empty results are normal, not an error |
| GET /users/:id/insurance | 200 + null | User may not have insurance on file |
| POST /sessions (invalid input) | 400 | Input validation failure, not a "not found" |

## Rules

- **200 + null for optional lookups** where "no data" is a valid, expected outcome
- **200 + empty array for list endpoints** with zero matches
- **404 only for required resources** accessed by ID or resources that SHOULD exist
- **Never 404 for searches or suggestions** that return zero results
- **Document the contract** in the endpoint description: "Returns null if no match found" or "Returns 404 if session does not exist"
- See also: `error-taxonomy` for the full HTTP status mapping
- See also: `api-endpoint-patterns` for endpoint structure conventions
