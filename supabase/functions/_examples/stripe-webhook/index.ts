// Use this when:
//   - Handling Stripe webhooks (payment_intent.succeeded, customer.subscription.*, invoice.*)
//   - Project has apps/mobile/ (Vercel rollback must NOT kill billing)
//   - You need raw body access for signature verification
//   - You need idempotency to prevent double-processing on retries
//
// Don't use this when:
//   - Web-only project with no mobile surface (still preferred, but optional)
//   - The event does not require billing side effects (use a simpler handler)
//   - You are handling Supabase Auth webhooks (use supabase/functions/auth-hook instead)

import Stripe from 'npm:stripe@14'
import { createClient, SupabaseClient } from 'jsr:@supabase/supabase-js@2'
import { logger } from '../../_shared/logger.ts'

const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!, {
  apiVersion: '2024-04-10',
})

const WEBHOOK_SECRET = Deno.env.get('STRIPE_WEBHOOK_SECRET')!
const SOURCE = 'stripe-webhook'

// Module-level admin client (service_role). Safe in Edge Functions because each
// invocation is isolated; no shared request state.
const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
)

/**
 * Dual error tracking: structured stdout log (captured by Supabase) + DB
 * fallback via log_event RPC (system_logs table). Edge Functions cannot import
 * lib/logging/ (Node runtime), so we call the RPC directly with service_role.
 * Best-effort: a logging failure must never break the webhook response.
 */
async function trackError(message: string, context: Record<string, unknown>) {
  logger.error(SOURCE, message, context)
  try {
    await supabase.rpc('log_event', {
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
  // 1. Reject non-POST early
  if (req.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405 })
  }

  // 2. Read raw body (required for Stripe signature verification)
  const body = await req.text()
  const signature = req.headers.get('Stripe-Signature')

  if (!signature) {
    return new Response('Missing Stripe-Signature header', { status: 400 })
  }

  // 3. Verify signature (prevents replay attacks and forged events)
  let event: Stripe.Event
  try {
    event = stripe.webhooks.constructEvent(body, signature, WEBHOOK_SECRET)
  } catch (err) {
    await trackError('Stripe signature verification failed', {
      error: err instanceof Error ? err.message : String(err),
    })
    return new Response('Invalid signature', { status: 400 })
  }

  // 4. Idempotency claim via RPC (atomic INSERT ... ON CONFLICT DO NOTHING).
  //    Returns true if this call recorded the event (process it), false if
  //    another invocation already claimed it (skip, return 200 to stop retries).
  //    Using an RPC instead of .from().insert() keeps Blueprint's RPC-first rule
  //    (.claude/rules/supabase.md) and guarantees atomicity under concurrent retries.
  const { data: isNew, error: claimError } = await supabase.rpc(
    'check_and_record_webhook_event',
    { p_stripe_event_id: event.id, p_event_type: event.type }
  )

  if (claimError) {
    await trackError('Idempotency claim failed', {
      event_id: event.id,
      event_type: event.type,
      error: claimError.message,
    })
    // Return 500 so Stripe retries. Better to reprocess than to drop.
    return new Response('Idempotency claim failed', { status: 500 })
  }

  if (!isNew) {
    // Already processed; return 200 to stop Stripe retries.
    return new Response(JSON.stringify({ received: true, duplicate: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  // 5. Dispatch by event type.
  //    Response-first pattern: this scaffold runs dispatch inline because the
  //    default handlers are short RPC calls (< 500ms total). If your handlers
  //    grow to send emails, call external APIs, or do multi-step orchestration
  //    (> 500ms), split into two functions: (a) verify + claim + 200, and
  //    (b) a separate processor invoked via supabase.functions.invoke or a
  //    webhook queue table. Standard: supabase/serverless-webhook-reliability.
  try {
    switch (event.type) {
      case 'payment_intent.succeeded': {
        const paymentIntent = event.data.object as Stripe.PaymentIntent
        await handlePaymentSucceeded(supabase, paymentIntent)
        break
      }

      case 'customer.subscription.created':
      case 'customer.subscription.updated': {
        const subscription = event.data.object as Stripe.Subscription
        await handleSubscriptionChange(supabase, subscription)
        break
      }

      case 'customer.subscription.deleted': {
        const subscription = event.data.object as Stripe.Subscription
        await handleSubscriptionCanceled(supabase, subscription)
        break
      }

      default:
        logger.info(SOURCE, 'Unhandled event type', { event_type: event.type })
    }
  } catch (err) {
    await trackError(`Error processing ${event.type}`, {
      event_id: event.id,
      event_type: event.type,
      error: err instanceof Error ? err.message : String(err),
    })
    // Return 500 to trigger Stripe retry (safe because idempotency check above).
    return new Response('Internal error', { status: 500 })
  }

  return new Response(JSON.stringify({ received: true }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
})

// ---------------------------------------------------------------------------
// Handlers (replace with your business logic)
// ---------------------------------------------------------------------------

async function handlePaymentSucceeded(
  supabase: SupabaseClient,
  paymentIntent: Stripe.PaymentIntent
) {
  const userId = paymentIntent.metadata?.user_id
  if (!userId) return

  await supabase.rpc('fulfill_payment', {
    p_payment_intent_id: paymentIntent.id,
    p_user_id: userId,
    p_amount: paymentIntent.amount,
  })
}

async function handleSubscriptionChange(
  supabase: SupabaseClient,
  subscription: Stripe.Subscription
) {
  // NOTE: Stripe deprecated `subscription.current_period_end` on the top-level
  // Subscription object in newer API versions (2025+). If you bump apiVersion
  // past '2024-04-10', read it from `subscription.items.data[0].current_period_end`.
  // Using a cast here keeps the scaffold compatible with the pinned 2024-04-10.
  const currentPeriodEnd = (subscription as unknown as { current_period_end: number })
    .current_period_end

  await supabase.rpc('upsert_subscription', {
    p_stripe_subscription_id: subscription.id,
    p_stripe_customer_id: subscription.customer as string,
    p_status: subscription.status,
    p_current_period_end: new Date(currentPeriodEnd * 1000).toISOString(),
  })
}

async function handleSubscriptionCanceled(
  supabase: SupabaseClient,
  subscription: Stripe.Subscription
) {
  await supabase.rpc('cancel_subscription', {
    p_stripe_subscription_id: subscription.id,
  })
}
