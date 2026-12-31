---
name: make-it-yours
description: Takes a new project from the template to its first deploy with its owner, step by step - brand, colors, Supabase, Vercel, Resend and Cloudflare. Use when the owner wants to put their brand on the project, connect its providers or publish it for the first time.
---

The steps are in `docs/fork-guide.md`. Open each section when you reach it and follow it as written; this file only gives the order and how to work with the owner. If `package.json` has the name `pareto`, this is the template: stop, and offer `start-here`.

## How to work

- The owner decides and logs in; you do the rest. Ask only for what the repo and the open accounts do not answer, a few questions at a time, in plain words.
- Never ask for a secret in the chat, and never print one. The owner puts it where the guide says.
- Before each command that writes to a hosted project, name the project and what will change, and wait for a yes.
- To continue an earlier session, read the repo and the GitHub issue "Before the first deploy", and check its boxes as you prove each row. Without that issue, open it once the project is on GitHub: `bash scripts/open-first-deploy-issue.sh`.

## Order

1. **What the app is.** "Decide before you build", and then "Make it yours". Ask for the name, the domain, the support email on that domain, the logo and the main color. From one logo, make the four files of the table in `DESIGN.md`. Show the owner the login page in light and dark, and one email, before you go on.
2. **Security setup**, once the project is on GitHub. The owner runs the script.
3. **Supabase**, the project for Production.
4. **Vercel**, from what goes before the import to its addresses. It stays private until the end.
5. **Email and Edge Functions**, with Resend.
6. **Production**: the auth settings and the rest of that section, and the captcha from step 2 of Turnstile.
7. **Preview**: Supabase, its variables in Vercel, its addresses and its emails again, with a second project without real data.
8. **Another login provider**, such as WorkOS, only if the project already uses one.
9. **Open it to people**, once the owner has seen the app working in its production address.

## At the end

When every required box of the issue is checked, delete the folder `.claude/skills/make-it-yours/` in its own commit. The guide and the table in `DESIGN.md` stay, for later changes. Tell the owner the address, what is still optional and what was not proved.
