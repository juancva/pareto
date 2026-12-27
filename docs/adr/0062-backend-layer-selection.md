# Backend logic goes in the simplest layer: RPC, Edge Function, Route Handler, Server Action

Supabase and Next.js offer four places for backend logic, and without one order each project picks differently. We use the first that fits in that order, so logic stays close to the data and any client can call it; a Server Action comes last because only the web app can call it. Webhooks always live in an Edge Function, so rolling back the web app does not stop them.
