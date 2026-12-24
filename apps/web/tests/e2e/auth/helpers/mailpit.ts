import { suiteAddress } from "../../../utils/suite-address";

const MAILPIT_BASE = suiteAddress("MAILPIT_URL");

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
  HTML?: string;
  Text?: string;
}

interface MailpitListResponse {
  total: number;
  messages: MailpitMessage[];
}

interface WaitForEmailOptions {
  since?: Date;
  subjectIncludes?: string;
  timeoutMs?: number;
  intervalMs?: number;
}

export async function waitForEmailTo(
  address: string,
  opts: WaitForEmailOptions = {},
): Promise<MailpitMessage> {
  const { since = new Date(), subjectIncludes, timeoutMs = 15_000, intervalMs = 500 } = opts;

  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    const searchUrl = `${MAILPIT_BASE}/api/v1/search?query=${encodeURIComponent(`to:"${address}"`)}&limit=20`;
    const res = await fetch(searchUrl);
    if (!res.ok) {
      throw new Error(`Mailpit search failed: ${res.status} ${res.statusText}`);
    }
    const body = (await res.json()) as MailpitListResponse;

    for (const msg of body.messages ?? []) {
      if (new Date(msg.Created) < since) continue;
      if (subjectIncludes && !msg.Subject.includes(subjectIncludes)) continue;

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

const DEFAULT_LINK_PATTERN =
  /https?:\/\/[^\s"'<>]+(?:\/auth\/v1\/verify|\/confirm|token_hash|type=(?:signup|recovery))[^\s"'<>]*/i;

export function extractLink(
  message: MailpitMessage,
  pattern: RegExp = DEFAULT_LINK_PATTERN,
): string {
  const raw = (message.Text || message.HTML || "").replace(/&amp;/g, "&");
  const match = raw.match(pattern);
  if (!match) {
    throw new Error(
      `extractLink: no URL matching ${pattern} found in message "${message.Subject}" (ID=${message.ID})`,
    );
  }
  return match[0].replace(/['"<>\s]+$/, "");
}

export async function clearMailpit(): Promise<void> {
  const res = await fetch(`${MAILPIT_BASE}/api/v1/messages`, {
    method: "DELETE",
  });
  if (!res.ok) {
    throw new Error(`clearMailpit: DELETE /api/v1/messages returned ${res.status}`);
  }
}

export interface GetEmailLinkOptions extends WaitForEmailOptions {
  linkPattern?: RegExp;
}

export async function getEmailLink(
  address: string,
  opts: GetEmailLinkOptions = {},
): Promise<string> {
  const { linkPattern, ...waitOpts } = opts;
  const message = await waitForEmailTo(address, waitOpts);
  return extractLink(message, linkPattern);
}

export async function getEmailCode(
  address: string,
  opts: WaitForEmailOptions = {},
): Promise<string> {
  const message = await waitForEmailTo(address, opts);
  const code = message.Text?.match(/\b\d{6}\b/)?.[0];
  if (!code) throw new Error(`getEmailCode: no six-digit code in message ID=${message.ID}`);
  return code;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
