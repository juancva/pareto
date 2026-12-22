# Security Policy

Pareto is a forkable template for production Next.js + Supabase apps. Because every
fork inherits this policy, the disclosure channel must remain functional even in downstream
copies. When forking, update the placeholders below.

## Reporting a Vulnerability

If you discover a security vulnerability in Pareto (or in a project forked from Pareto):

1. **Do NOT open a public issue.** Public issues are indexed by search engines and AI crawlers.
2. **Use GitHub Security Advisories** (preferred): [Create a new advisory](https://github.com/juancva/pareto/security/advisories/new). This creates a private channel between you and the maintainers.
3. **Or email:** security@<your-domain> (fork maintainers: replace with your contact).

Include in your report:

- A description of the vulnerability and its impact.
- Steps to reproduce (proof of concept code is welcome; do not include real user data).
- The affected version or commit SHA.
- Your suggested remediation, if you have one.
- Your name or handle if you want public credit after the fix ships.

## Response Timeline

| Stage                                        | Target                                                         |
| -------------------------------------------- | -------------------------------------------------------------- |
| Acknowledgment                               | within 72 hours                                                |
| Initial assessment + severity classification | within 7 days                                                  |
| Fix or coordinated disclosure plan           | within 30 days for critical, 90 days for high                  |
| Public disclosure                            | after fix is released and forks have a reasonable patch window |

We follow [coordinated disclosure](https://en.wikipedia.org/wiki/Coordinated_vulnerability_disclosure):
fixes ship before public details.

## Scope

This policy covers:

- The Pareto template repository itself (this repo).
- Code patterns and standards documented in `docs/standards/` that, if misapplied, would
  produce a vulnerability in any fork.

Forks: the fork maintainer owns vulnerabilities specific to their deployment. Report those
to the fork's own SECURITY.md or maintainer contact.

## Out of Scope

The following are not vulnerabilities in Pareto itself:

- **Third-party dependency CVEs.** Report upstream to the dependency maintainer. Pareto's
  CI tracks these via Dependabot + `pnpm audit` (see `.github/dependabot.yml` and
  `.github/workflows/security.yml`).
- **Social engineering** attacks against template users or contributors.
- **Issues requiring physical access** to a victim's machine.
- **Self-XSS** in developer tools or local-only debug surfaces.
- **Missing best-practice headers in deployed forks.** Forks own their deployment config.

## What We Care About Most

For a forkable template, the highest-impact reports are patterns that, if shipped to many
forks, would create vulnerabilities at scale:

- Default RLS policies that leak data across tenants.
- Auth flows that bypass session validation.
- Webhook handlers without signature verification.
- Stripe / payment paths without idempotency keys.
- Server actions or RPCs missing input validation.
- Secrets that could be committed by default (e.g., misconfigured `.env.example`).
- CI workflows that could be exploited to exfiltrate secrets (e.g., `pull_request_target` misuse).

## Public Acknowledgment

After a fix ships, we credit reporters in the security advisory unless they prefer to remain anonymous.
We do NOT operate a paid bug bounty at this time.

## Cryptographic Verification

For sensitive reports, request a PGP key via the email channel above. We will provide one if
the report warrants encrypted transit.
