---
TITLE: Auth UX Copy — Anti-Enumeration Patterns
AI_CONTEXT: Load when writing success state copy for magic link, forgot password, or any auth form that sends an email.
DEPENDENCIES:
  - global/security-first.md
TECH: [supabase, nextjs, general]
---

# Auth UX Copy — Anti-Enumeration Patterns

> **Security rule:** Never confirm or deny whether an email address has an account. Always use conditional language in success states.

---

## Magic Link — Success State

After the user submits their email to receive a magic link:

```
If {email} is associated with an account, you'll receive a magic link to sign in.
Click the link in the email to continue.
```

**Helper note (muted box):**

```
The link expires in 10 minutes. Check your spam folder if you don't see it.
```

**Why not "We sent a link to {email}":** With `shouldCreateUser: false`, no email is sent when the account doesn't exist. Saying "we sent" implies an email was sent, which reveals account existence.

**Code path:** `components/magic-link-form.tsx` — `sentToEmail` state block.

---

## Forgot Password — Success State

After the user submits their email to receive a reset link:

```
If {email} is associated with an account, you'll receive a password reset link.
Follow the link in the email to set a new password.
```

**Spam hint (inline, end of body paragraph):**

```
Check your spam folder if it doesn't arrive.
```

This is appended to the end of the main `<p>` body, not in a separate CardDescription. Keeps the success card clean with one text block.

**Code path:** `components/forgot-password-form.tsx` — `success` state block.

---

## General Rule

| Pattern                                                       | Anti-pattern                                       |
| ------------------------------------------------------------- | -------------------------------------------------- |
| "If {email} is associated with an account, you'll receive..." | "We sent a link to {email}"                        |
| "Check your spam folder if it doesn't arrive."                | "Make sure you have an account with this address." |
| Show the email address the user entered                       | Hide the email entirely                            |

Always show the email address for UX clarity (user knows where to check), but wrap it in conditional language for security.

This applies to: magic link, forgot password, sign-up confirmation, email change confirmation — any flow where no email is sent when the address is unrecognized.

---

Last Updated: 2026-04-05
