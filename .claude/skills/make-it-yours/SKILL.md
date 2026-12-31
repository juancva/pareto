---
name: make-it-yours
description: Takes a new project from the template to its first deploy with its owner, step by step - brand, colors, Supabase, Vercel, Resend and Cloudflare. Use when the owner wants to put their brand on the project, connect its providers or publish it for the first time.
---

The steps are in `docs/fork-guide.md`. Open each section when you reach it and follow it as written; this file only gives the order and how to work with the owner. If `package.json` has the name `pareto`, this is the template: stop, and offer `start-here`.

## How to work

- The owner decides and logs in; you do the rest. Ask a few questions at a time, in plain words.
- Never ask for a secret in the chat, and never print one. The owner puts it where the guide says.
- To continue an earlier session, read the repo and the GitHub issue "Before the first deploy", and check its boxes as you prove each row. `bash scripts/open-first-deploy-issue.sh` opens it if it is missing.

## Order

1. Follow the sections of the guide in order, for Production, up to "Open it to people". In "Make it yours", show the owner the login page in light and dark, and one email, before you go on.
2. **Preview**: Supabase, its variables in Vercel, its addresses and its emails again, with a second project without real data.
3. **Open it to people** only once the owner has seen the app working in its production address.

## At the end

When every required box of the issue is checked, delete the folder `.claude/skills/make-it-yours/` in its own commit. The guide and the table in `DESIGN.md` stay, for later changes. Tell the owner the address, what is still optional and what was not proved.
