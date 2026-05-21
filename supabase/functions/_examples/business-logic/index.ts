// Use this when:
//   - Business logic needed by BOTH apps/web AND apps/mobile
//   - Logic is not SQL-pure (has conditional branching, external API calls, or multi-step orchestration)
//   - You need a stable URL decoupled from the Vercel deploy
//   - The operation must survive Vercel rollbacks
//
// Don't use this when:
//   - Logic is SQL-pure (no transformation): use an RPC (supabase.rpc) instead
//   - Logic is web-only and passes the 2-year test: Server Action is acceptable
//   - You need AI streaming: use apps/web/app/api/ai/chat/route.ts instead
//   - You need raw body for webhook signatures: create a dedicated Edge Function with raw req.text()

import { createClient } from 'jsr:@supabase/supabase-js@2'
import { logger } from '../../_shared/logger.ts'

const SOURCE = 'business-logic'

// Admin client (service_role) for fallback logging via log_event RPC.
// User-scoped client is created per-request below to keep RLS enforced.
const adminSupabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
)

/**
 * Dual error tracking: structured stdout log (captured by Supabase) + DB
 * fallback via log_event RPC (system_logs table). Best-effort: never throws.
 */
async function trackError(message: string, context: Record<string, unknown>) {
  logger.error(SOURCE, message, context)
  try {
    await adminSupabase.rpc('log_event', {
      p_level: 'error',
      p_source: SOURCE,
      p_message: message,
      p_context: context,
    })
  } catch (err) {
    logger.error(SOURCE, 'log_event RPC failed', { err: String(err) })
  }
}

Deno.serve(async (req: Request) => {
  // 1. Only accept POST
  if (req.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 })
  }

  // 2. Authenticate: verify JWT from Authorization header
  //    Works for both web (session token) and mobile (expo-secure-store token)
  const authHeader = req.headers.get('Authorization')
  if (!authHeader?.startsWith('Bearer ')) {
    return new Response(
      JSON.stringify({ error: 'Missing or invalid Authorization header' }),
      { status: 401, headers: { 'Content-Type': 'application/json' } }
    )
  }

  const token = authHeader.replace('Bearer ', '')

  // 3. Create user-scoped client (RLS enforced)
  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: `Bearer ${token}` } } }
  )

  // 4. Verify the token is valid and get the user
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) {
    return new Response(
      JSON.stringify({ error: 'Unauthorized' }),
      { status: 401, headers: { 'Content-Type': 'application/json' } }
    )
  }

  // 5. Parse and validate input
  let body: { exampleParam: string }
  try {
    body = await req.json()
  } catch {
    return new Response(
      JSON.stringify({ error: 'Invalid JSON body' }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    )
  }

  const { exampleParam } = body
  if (!exampleParam) {
    return new Response(
      JSON.stringify({ error: 'exampleParam is required' }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    )
  }

  // 6. Business logic (replace with your actual logic)
  //    Use supabase.rpc() for SQL operations to keep RLS enforced
  try {
    const { data, error } = await supabase.rpc('example_business_operation', {
      p_user_id: user.id,
      p_param: exampleParam,
    })

    if (error) throw error

    // Optional: call an external API
    // const externalResult = await fetch('https://api.example.com/...', { ... })

    return new Response(
      JSON.stringify({ data }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    )
  } catch (err) {
    await trackError('Business logic error', {
      user_id: user.id,
      error: err instanceof Error ? err.message : String(err),
    })
    return new Response(
      JSON.stringify({ error: 'Internal server error' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    )
  }
})

// ---------------------------------------------------------------------------
// How to call from web (Next.js)
// ---------------------------------------------------------------------------
// import { createClient } from '@/lib/supabase/client'
//
// const supabase = createClient()
// const { data: sessionData } = await supabase.auth.getSession()
// const token = sessionData.session?.access_token
//
// const { data, error } = await supabase.functions.invoke('business-logic', {
//   body: { exampleParam: 'value' },
// })
// // supabase.functions.invoke automatically attaches the session token

// ---------------------------------------------------------------------------
// How to call from mobile (Expo)
// ---------------------------------------------------------------------------
// import { supabase } from '@pareto/db'  // resolves to client.native.ts
//
// const { data, error } = await supabase.functions.invoke('business-logic', {
//   body: { exampleParam: 'value' },
// })
// // Same call, works because supabase.functions.invoke is platform-agnostic
