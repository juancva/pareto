// Mailpit helpers for QA flows. Local Inbucket at 127.0.0.1:54324.
const BASE = 'http://127.0.0.1:54324/api/v1';

export async function listMessages({ to, subject } = {}) {
  const res = await fetch(`${BASE}/messages?limit=50`);
  if (!res.ok) throw new Error(`mailpit list ${res.status}`);
  const json = await res.json();
  let msgs = json.messages || [];
  if (to) msgs = msgs.filter(m => m.To?.some(t => t.Address.toLowerCase() === to.toLowerCase()));
  if (subject) msgs = msgs.filter(m => m.Subject?.toLowerCase().includes(subject.toLowerCase()));
  return msgs;
}

export async function getMessage(id) {
  const res = await fetch(`${BASE}/message/${id}`);
  if (!res.ok) throw new Error(`mailpit get ${res.status}`);
  return res.json();
}

export async function deleteAll() {
  await fetch(`${BASE}/messages`, { method: 'DELETE' });
}

// Poll for an email matching {to, subject}. Returns first link in HTML body.
export async function waitForEmailLink({ to, subject, timeoutMs = 15000, pollMs = 500 } = {}) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const msgs = await listMessages({ to, subject });
    if (msgs.length > 0) {
      const full = await getMessage(msgs[0].ID);
      // Prefer plain text (no HTML encoding); fall back to HTML with entity decode.
      const src = full.Text || full.HTML || '';
      const match = src.match(/https?:\/\/[^\s"'<>]+/);
      if (match) {
        const link = match[0]
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&#x3D;/g, '=');
        return { link, message: full };
      }
    }
    await new Promise(r => setTimeout(r, pollMs));
  }
  throw new Error(`mailpit: no email for to=${to} subject=${subject} within ${timeoutMs}ms`);
}
