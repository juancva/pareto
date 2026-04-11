---
TITLE: Step Flow
AI_CONTEXT: Load when implementing Step Flow.
DEPENDENCIES:
  - ../README.md
TECH:
  - nextjs
  - supabase
STATUS: active
---

# Step Flow

## Implementation

`OnboardingFlow` is a Dialog modal component that conditionally renders in `app/(app)/layout.tsx` when the server detects **both** `profiles.app_role === "admin"` AND `profiles.onboarding_completed_at IS NULL`. Standard members (app_role = "standard") are sent directly to the portal without seeing the wizard; the brand/admin setup is admin-only by design.

`StepWizard` is a generic multi-step shell: accepts `steps` array (title, description, content, optional `onNext` async handler), renders a progress bar, step counter (`Step N of M`), and a footer with Back / Next / Skip buttons. Skip is shown on all steps except the final one.

## Steps (current)

| Step | Name        | Content                                                                                | Skip allowed        |
| ---- | ----------- | -------------------------------------------------------------------------------------- | ------------------- |
| 1    | Welcome     | Greeting, fork app name, brief orientation                                             | Yes                 |
| 2    | Brand Setup | `BrandSettingsFields` — app name, primary color, font family, border radius, logo path | Yes                 |
| 3    | Done        | Confirmation, CTA to portal                                                            | No (auto-completes) |

## Completion

Step 3 calls `completeOnboardingAction()` (`lib/actions/onboarding.ts`), a Next.js server action that invokes the `complete_onboarding()` SECURITY DEFINER RPC. The RPC sets `profiles.onboarding_completed_at = now()` using `app.bypass_trigger` GUC to bypass the `protect_profile_fields` trigger. Idempotent — no-op if already completed.

## Related

- `components/onboarding/onboarding-flow.tsx` — wizard component
- `components/onboarding/step-wizard.tsx` — generic shell
- `components/admin/brand-settings-fields.tsx` — reused in Step 2
- `lib/actions/onboarding.ts` — server action
- `supabase/migrations/20260406014702_complete_onboarding.sql` — RPC migration
