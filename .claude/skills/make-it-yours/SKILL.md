---
name: make-it-yours
description: Takes a new project from the template to its first deploy with its owner, step by step - brand, colors, Supabase, Vercel, Resend and Cloudflare. Use when the owner wants to put their brand on the project, connect its providers or publish it for the first time.
---

The steps are in `docs/fork-guide.md`. Open each section when you reach it and follow it as written; this file only gives the order and how to work with the owner. If `package.json` has the name `pareto`, this is the template: stop, and offer `start-here`.

## How to work

- The owner decides and logs in; you do the rest. Ask only for what the repo and the open accounts do not answer, a few questions at a time, in plain words.
- Never ask for a secret in the chat, and never print one. The owner puts it where the guide says.
- Before each command that writes to a hosted project, name the project and what will change, and wait for a yes.
- To continue an earlier session, read the repo and the GitHub issue "Before the first deploy", and check its boxes as you prove each row. Without that issue, open it: `bash scripts/open-first-deploy-issue.sh`.

## Order

1. **What the app is.** "Decide before you build", and then "Make it yours". Ask for the name, the support email, the logo and the main color. From one logo, make the four files of the table in `DESIGN.md`. Show the owner the login page in light and dark, and one email, before you go on.
2. **Security setup.** The owner runs the script.
3. **Supabase.** First the project for Production, and later another without real data for Preview.
4. **Before the import in Vercel.** The import publishes `main`, so the brand, `[remotes.production]` and the captcha widget go first. The production build fails and names what is missing.
5. **Vercel**, private until the end, and its addresses.
6. **Email and Edge Functions**, with Resend.
7. **Production**: the auth settings, the captcha and the rest of that section.
8. **Another login provider**, such as WorkOS, only if the project already uses one.
9. **Open it to people**, once the owner has seen the app working in its production address.

## At the end

When every required box of the issue is checked, delete the folder `.claude/skills/make-it-yours/` in its own commit. The guide and the table in `DESIGN.md` stay, for later changes. Tell the owner the address, what is still optional and what was not proved.
