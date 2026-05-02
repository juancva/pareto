/**
 * Unit tests for runOnboardingCompletion orchestration function.
 *
 * @priority P1
 * @type unit
 * @critical-path No — but guards against silent brand save failure propagating to complete.
 *
 * Covers:
 *  - admin + brand success + complete success: onSuccess called, toastError not called
 *  - admin + brand error: toastError called, complete NOT called, onSuccess NOT called
 *  - non-admin + complete success: updateBrand NOT called, onSuccess called
 *  - admin + brand success + complete error: toastError called, onSuccess NOT called
 */

import { describe, it, expect, vi } from "vitest";
import { runOnboardingCompletion } from "@/lib/onboarding/run-completion";
import type { RunCompletionDeps } from "@/lib/onboarding/run-completion";
import { DEFAULT_BRAND_SETTINGS } from "@/types/brand-settings";
import { actionOk, actionFail } from "@/lib/actions/types";

function makeDeps(overrides: Partial<RunCompletionDeps> = {}): RunCompletionDeps {
  return {
    isAdmin: true,
    brand: { ...DEFAULT_BRAND_SETTINGS },
    updateBrand: vi.fn().mockResolvedValue(actionOk(null)),
    complete: vi.fn().mockResolvedValue(actionOk(null)),
    toastError: vi.fn(),
    onSuccess: vi.fn(),
    ...overrides,
  };
}

describe("runOnboardingCompletion", () => {
  describe("admin user", () => {
    it("calls onSuccess when brand save and complete both succeed", async () => {
      const deps = makeDeps({ isAdmin: true });

      await runOnboardingCompletion(deps);

      expect(deps.updateBrand).toHaveBeenCalledOnce();
      expect(deps.complete).toHaveBeenCalledOnce();
      expect(deps.toastError).not.toHaveBeenCalled();
      expect(deps.onSuccess).toHaveBeenCalledOnce();
    });

    it("shows error and stops when brand save fails — does NOT call complete or onSuccess", async () => {
      const deps = makeDeps({
        isAdmin: true,
        updateBrand: vi.fn().mockResolvedValue(actionFail("unexpected", "Brand save failed")),
      });

      await runOnboardingCompletion(deps);

      expect(deps.updateBrand).toHaveBeenCalledOnce();
      expect(deps.complete).not.toHaveBeenCalled();
      expect(deps.toastError).toHaveBeenCalledWith("Brand save failed");
      expect(deps.onSuccess).not.toHaveBeenCalled();
    });

    it("shows error and does NOT call onSuccess when complete fails after brand success", async () => {
      const deps = makeDeps({
        isAdmin: true,
        complete: vi.fn().mockResolvedValue(actionFail("unexpected", "Complete failed")),
      });

      await runOnboardingCompletion(deps);

      expect(deps.updateBrand).toHaveBeenCalledOnce();
      expect(deps.toastError).toHaveBeenCalledWith("Complete failed");
      expect(deps.onSuccess).not.toHaveBeenCalled();
    });
  });

  describe("non-admin user", () => {
    it("skips updateBrand and calls onSuccess when complete succeeds", async () => {
      const deps = makeDeps({ isAdmin: false });

      await runOnboardingCompletion(deps);

      expect(deps.updateBrand).not.toHaveBeenCalled();
      expect(deps.complete).toHaveBeenCalledOnce();
      expect(deps.toastError).not.toHaveBeenCalled();
      expect(deps.onSuccess).toHaveBeenCalledOnce();
    });

    it("shows error and does NOT call onSuccess when complete fails", async () => {
      const deps = makeDeps({
        isAdmin: false,
        complete: vi.fn().mockResolvedValue(actionFail("auth_required", "Not authenticated")),
      });

      await runOnboardingCompletion(deps);

      expect(deps.updateBrand).not.toHaveBeenCalled();
      expect(deps.toastError).toHaveBeenCalledWith("Not authenticated");
      expect(deps.onSuccess).not.toHaveBeenCalled();
    });
  });
});
