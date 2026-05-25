/**
 * Mailpit helper for E2E email-link tests.
 *
 * Mailpit is bundled with `supabase start` and captures outbound SMTP at
 * http://127.0.0.1:54324. These helpers poll its REST API to obtain real
 * emails sent by GoTrue (confirmation, recovery) and extract the action links
 * from them.
 *
 * ADR-0109 seam note: `getEmailLink()` is the single public entry tests
 * call. Its E2E implementation uses the Mailpit adapter (this file). The
 * unit-only adapter -- admin `generateLink` -- is documented in ADR-0109 but
 * NOT implemented here; unit tests that bypass the real mail flow use it
 * directly via the Supabase admin API.
 *
 * Two real adapters (Mailpit for E2E, generateLink for unit) justify the seam
 * per the seam-as-reversibility standard. No speculative strategy registries.
 */

const MAILPIT_BASE = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";

export interface MailpitAddress {
  Name: string;
  Address: string;
}

export interface MailpitMessage {
  ID: string;
  MessageID: string;
  From: MailpitAddress;
  To: MailpitAddress[];
  Subject: string;
  Created: string;
  /** Present only after fetching the full message via GET /api/v1/message/{ID}. */
  HTML?: string;
  /** Present only after fetching the full message via GET /api/v1/message/{ID}. */
  Text?: string;
}

interface MailpitListResponse {
  total: number;
  messages: MailpitMessage[];
}

interface WaitForEmailOptions {
  /**
   * Ignore messages created before this date. Defaults to "now" at call time,
   * so stale messages from a previous run never satisfy the wait.
   */
  since?: Date;
  /** Match only messages whose Subject contains this string. */
  subjectIncludes?: string;
  /** Maximum time to wait before throwing. Default: 15000 ms. */
  timeoutMs?: number;
  /** Poll interval. Default: 500 ms. */
  intervalMs?: number;
}

/**
 * Poll Mailpit until a message arrives for `address` or `timeoutMs` elapses.
 * Returns the full message (HTML + Text populated).
 *
 * Polling, not sleeping: we check on a fixed interval and bail once we find a
 * match. A single `sleep` would either waste time or race against slow GoTrue
 * delivery; polling converges as soon as the email lands.
 */
export async function waitForEmailTo(
  address: string,
  opts: WaitForEmailOptions = {},
): Promise<MailpitMessage> {
  const { since = new Date(), subjectIncludes, timeoutMs = 15_000, intervalMs = 500 } = opts;

  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    // Search by recipient. Mailpit supports `to:"addr@x.com"` in the query param.
    const searchUrl = `${MAILPIT_BASE}/api/v1/search?query=${encodeURIComponent(`to:"${address}"`)}&limit=20`;
    const res = await fetch(searchUrl);
    if (!res.ok) {
      throw new Error(`Mailpit search failed: ${res.status} ${res.statusText}`);
    }
    const body = (await res.json()) as MailpitListResponse;

    for (const msg of body.messages ?? []) {
      // Filter out messages older than `since` to isolate the current run.
      if (new Date(msg.Created) < since) continue;
      if (subjectIncludes && !msg.Subject.includes(subjectIncludes)) continue;

      // Fetch the full message to populate HTML/Text.
      const full = await fetchFullMessage(msg.ID);
      return full;
    }

    await sleep(intervalMs);
  }

  throw new Error(
    `waitForEmailTo: no email for "${address}" arrived within ${timeoutMs}ms` +
      (subjectIncludes ? ` (subject must include "${subjectIncludes}")` : ""),
  );
}

async function fetchFullMessage(id: string): Promise<MailpitMessage> {
  const res = await fetch(`${MAILPIT_BASE}/api/v1/message/${id}`);
  if (!res.ok) {
    throw new Error(`Mailpit message fetch failed for ID=${id}: ${res.status}`);
  }
  return res.json() as Promise<MailpitMessage>;
}

/**
 * Default pattern matches any Supabase confirmation or recovery link:
 *   - /auth/v1/verify?... (GoTrue verify endpoint)
 *   - /confirm?token_hash=...
 *   - /callback?code=...  (PKCE)
 */
const DEFAULT_LINK_PATTERN =
  /https?:\/\/[^\s"'<>]+(?:\/auth\/v1\/verify|\/confirm|token_hash|type=(?:signup|recovery))[^\s"'<>]*/i;

/**
 * Extract the first action URL from a Mailpit message.
 * Prefers the plain-text body (raw URLs); falls back to HTML with &amp; decoded.
 */
export function extractLink(
  message: MailpitMessage,
  pattern: RegExp = DEFAULT_LINK_PATTERN,
): string {
  // Prefer the plain-text body: its URLs are raw. The HTML body encodes the
  // query-string separator as &amp;, which corrupts the link (GoTrue then sees
  // "amp;type" / "amp;redirect_to" and the verify silently no-ops). Decode &amp;
  // as a safety net in case only the HTML body is present.
  const raw = (message.Text || message.HTML || "").replace(/&amp;/g, "&");
  const match = raw.match(pattern);
  if (!match) {
    throw new Error(
      `extractLink: no URL matching ${pattern} found in message "${message.Subject}" (ID=${message.ID})`,
    );
  }
  // Strip any trailing quote/bracket/whitespace characters from the URL.
  return match[0].replace(/['"<>\s]+$/, "");
}

/**
 * Delete all messages from Mailpit. Call in beforeEach/afterEach to prevent
 * cross-test contamination.
 */
export async function clearMailpit(): Promise<void> {
  const res = await fetch(`${MAILPIT_BASE}/api/v1/messages`, {
    method: "DELETE",
  });
  if (!res.ok) {
    throw new Error(`clearMailpit: DELETE /api/v1/messages returned ${res.status}`);
  }
}

// ---------------------------------------------------------------------------
// Public seam: E2E adapter (Mailpit). Unit adapter: admin generateLink (ADR-0109).
// ---------------------------------------------------------------------------

export interface GetEmailLinkOptions extends WaitForEmailOptions {
  /** Override the link extraction pattern. */
  linkPattern?: RegExp;
}

/**
 * Wait for a confirmation or recovery email to arrive for `address` and return
 * the action URL extracted from it.
 *
 * This is the single entry point tests should call. It composes
 * `waitForEmailTo` + `extractLink` so tests never import those separately.
 *
 * Seam: the unit-only counterpart is `supabase.auth.admin.generateLink(...)`.
 * Per ADR-0109, generateLink is reserved for unit tests; E2E must go through
 * real email to prove the GoTrue -> SMTP -> link -> app chain is wired.
 */
export async function getEmailLink(
  address: string,
  opts: GetEmailLinkOptions = {},
): Promise<string> {
  const { linkPattern, ...waitOpts } = opts;
  const message = await waitForEmailTo(address, waitOpts);
  return extractLink(message, linkPattern);
}

// ---------------------------------------------------------------------------
// Internal
// ---------------------------------------------------------------------------

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
