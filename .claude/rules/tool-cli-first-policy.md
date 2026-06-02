# Tool CLI-First Policy

Project-level mirror of `~/.claude/rules/tool-cli-first-policy.md`. Forks of this template inherit it via this file.

**Policy (MANDATORY):** When integrating or operating any external tool/service (Resend, Stripe, Supabase, Vercel, GCP, GitHub, Cloudflare, Twilio, etc.), prefer the official **CLI** as the default driver. MCP is a fallback, not the default. Choosing MCP over an existing CLI requires a cited reason. The choice is **research-gated**: confirm whether a CLI exists and covers the operation BEFORE defaulting to MCP.

Sister domain-specific rules already in this template: `.claude/rules/browser-engine-policy.md` (agent-browser CLI default). This rule is the cross-tool default.

## Trigger

You are about to integrate/operate an external tool (setup, deploy, secrets, domain/DNS, send/test, register webhook, status, logs) AND the plan defaults to an MCP call when an official CLI exists and covers it, AND CLI existence/coverage was not checked first.

## Decision sequence

1. Does an official CLI exist? (research-gate: vendor docs, `which <cli>`, registry)
2. Does the CLI cover the operation? If yes → use the CLI.
3. Is the operation in the fallback list? If yes → MCP justified; cite the signal.
4. None → CLI is mandatory. "Already connected" / "just in case" is not valid.

## MCP fallback list (only valid reasons to prefer MCP over an existing CLI)

| Signal | Example |
|---|---|
| (a) No CLI exists | SaaS ships only MCP/API |
| (b) CLI lacks the op | Audiences/contacts, historical bulk logs, analytics aggregation |
| (c) Runtime/interactive | Live log tail, runtime data queries, automation triggers |
| (d) Vendor blocks CLI path | Documented vendor limitation |

## Skill authoring requirement

Skills driving an external tool MUST include a "Tooling" section citing this rule + the CLI used + MCP fallback condition.

## Review enforcement

`/code-review` and `/full-review-loop` flag MCP-first defaults lacking a cited fallback signal when a covering CLI exists. Severity: should-fix.

## Skip when

- No CLI exists (signal a). Operation in fallback list (b/c/d) with signal cited. Non-tool work. A domain rule already governs the tool and is followed. User said "use the MCP for this" (one-shot).

## Cross-references

- User SSoT: `~/.claude/rules/tool-cli-first-policy.md`
- Sister rule: `.claude/rules/browser-engine-policy.md`
- Consuming skills: `/setup-resend`, `/setup-providers`, `/setup-vercel`, `/setup-supabase`
