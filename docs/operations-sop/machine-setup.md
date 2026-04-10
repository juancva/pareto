---
TITLE: Machine Setup — Full Development Environment
AI_CONTEXT: Load when setting up a new machine for Blueprint development. Covers system tools, project setup, and verification.
DEPENDENCIES:
  - ./local-setup.md
TECH: [domain]
---

# Machine Setup

Complete checklist for setting up any new machine to develop with Blueprint.

## 1. System Tools

```bash
# Homebrew (macOS)
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

# Node.js via nvm
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash
nvm install --lts

# pnpm
corepack enable && corepack prepare pnpm@latest --activate

# Docker Desktop
brew install --cask docker
# Open Docker Desktop and accept terms

# Supabase CLI
brew install supabase/tap/supabase

# Git (usually pre-installed on macOS)
git --version
```

## 2. Verify Tools

```bash
node --version       # v22+
pnpm --version       # 9+
docker --version     # 27+
supabase --version   # 2.70+
git --version        # 2.39+
```

## 3. Claude Code Config

```bash
# Sync all Claude Code settings, MCPs, agents, skills
claude /claude:sync
```

This covers: `settings.json`, MCP servers, agents, skills, commands, rules.

## 4. Project Setup

```bash
git clone <repo-url> blueprint
cd blueprint
pnpm install

# Start local Supabase
pnpm supabase:start

# Web: Next.js loads env from apps/web/ (not repo root)
cp apps/web/.env.example apps/web/.env.local
# Edit apps/web/.env.local with values from `pnpm supabase:status`

# Mobile (optional): Expo
cp apps/mobile/.env.example apps/mobile/.env.local
# Same URL + anon key as web; variable names are EXPO_PUBLIC_*
```

## 5. Verify Everything Works

```bash
pnpm supabase:reset  # Apply migrations + seed
pnpm dev             # Start dev server at http://localhost:3000
```

Test: open http://localhost:3000, sign up with any email, check Inbucket at http://127.0.0.1:54324 for confirmation email.

## Notes

- Docker Desktop must be running before `supabase start`
- Local Supabase uses ports 54321-54327 — ensure nothing else uses them
- `.env.local` is gitignored — each machine has its own
- See `local-setup.md` for detailed migration workflow and test users
