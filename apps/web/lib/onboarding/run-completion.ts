import type { BrandSettings } from "@/types/brand-settings";
import type { ActionResult } from "@/lib/actions/types";

export interface RunCompletionDeps {
  isAdmin: boolean;
  brand: BrandSettings;
  updateBrand: (brand: BrandSettings) => Promise<ActionResult<null>>;
  complete: () => Promise<ActionResult<null>>;
  toastError: (msg: string) => void;
  onSuccess: () => void;
}

/**
 * Orchestrates onboarding completion:
 *  1. If admin, persist brand settings first. Bail on error.
 *  2. Mark onboarding complete. Bail on error.
 *  3. Call onSuccess (e.g. router.refresh()).
 *
 * Pure function — no React, no Next.js, no Supabase. Fully unit-testable.
 */
export async function runOnboardingCompletion(deps: RunCompletionDeps): Promise<void> {
  if (deps.isAdmin) {
    const brandResult = await deps.updateBrand(deps.brand);
    if (brandResult.error) {
      deps.toastError(brandResult.error.message);
      return;
    }
  }

  const completeResult = await deps.complete();
  if (completeResult.error) {
    deps.toastError(completeResult.error.message);
    return;
  }

  deps.onSuccess();
}
