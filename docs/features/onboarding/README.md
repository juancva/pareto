---
TITLE: Onboarding
AI_CONTEXT: Load when implementing wizards, user tours, or onboarding checklists.
DEPENDENCIES: []
TECH:
  - nextjs
  - supabase
STATUS: active
---

# Onboarding

3-step Dialog modal wizard shown on first login (`profiles.onboarding_completed_at IS NULL`). Injected via `(app)/layout.tsx`. Uses a generic `StepWizard` shell. Brand Setup step reuses the extracted `BrandSettingsFields` controlled component. Completion calls `complete_onboarding()` SECURITY DEFINER RPC via a server action.

## Shipped (wizard sub-feature)

- `components/onboarding/onboarding-flow.tsx` — 3-step wizard (Welcome, Brand Setup, Done) in a Dialog modal
- `components/onboarding/step-wizard.tsx` — generic multi-step wizard shell (progress bar, step counter, next/back/skip footer)
- `components/admin/brand-settings-fields.tsx` — extracted controlled brand settings fields, reused in both admin settings form and onboarding wizard
- `lib/actions/onboarding.ts` — `completeOnboardingAction` server action calling `complete_onboarding()` RPC
- `supabase/migrations/20260406014702_complete_onboarding.sql` — SECURITY DEFINER RPC using `app.bypass_trigger` GUC

## Not yet shipped

- Checklist: post-signup task list with completion tracking
- Tooltips/tours: guided product tour, first-time hints
- Role-based or use-case-based onboarding paths

## Related Standards

- See `agent-os/standards/frontend/form-patterns.md`
- See `docs/architecture/technical-inventory/db-functions.md` — `complete_onboarding()` entry
