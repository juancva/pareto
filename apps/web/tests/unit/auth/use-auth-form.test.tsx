/**
 * Unit tests for useAuthForm hook (P0 - auth UI infrastructure).
 *
 * Covers:
 *  - happy path: onSubmit called with parsed values, no errors
 *  - thrown error: surfaces on form.errors.root via handleAuthError
 *  - validation error: onSubmit NOT called when schema rejects
 *  - isSubmitting toggles during async work
 *
 * Standard: .claude/skills/project-standards/reference/testing-tooling.md (P0 auth)
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import { z } from "zod/v4";

const { mockHandleAuthError } = vi.hoisted(() => ({
  mockHandleAuthError: vi.fn((err) => `mapped: ${(err as Error).message}`),
}));

vi.mock("@repo/db/errors", () => ({
  handleAuthError: mockHandleAuthError,
}));

import { useAuthForm } from "@/lib/auth/use-auth-form";

const schema = z.object({
  email: z.email(),
  password: z.string().min(8),
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe("useAuthForm", () => {
  it("calls onSubmit with valid values and resolves cleanly", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() =>
      useAuthForm({
        schema,
        defaultValues: { email: "u@test.dev", password: "abcdefgh" },
        onSubmit,
      }),
    );

    await act(async () => {
      await result.current.submit();
    });

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith(
      { email: "u@test.dev", password: "abcdefgh" },
      expect.any(Object),
    );
    expect(result.current.form.formState.errors.root).toBeUndefined();
  });

  it("surfaces thrown error on form.errors.root via handleAuthError", async () => {
    const error = new Error("Invalid login");
    const onSubmit = vi.fn().mockRejectedValue(error);
    const { result } = renderHook(() => {
      const hook = useAuthForm({
        schema,
        defaultValues: { email: "u@test.dev", password: "abcdefgh" },
        onSubmit,
      });
      // Subscribe to formState during render so RHF proxy fires re-renders.
      void hook.form.formState.errors;
      return hook;
    });

    await act(async () => {
      await result.current.submit();
    });

    expect(mockHandleAuthError).toHaveBeenCalledWith(error);
    expect(result.current.form.getFieldState("root" as never).error?.message).toBe(
      "mapped: Invalid login",
    );
  });

  it("does NOT call onSubmit when schema validation fails", async () => {
    const onSubmit = vi.fn();
    const { result } = renderHook(() =>
      useAuthForm({
        schema,
        defaultValues: { email: "not-an-email", password: "short" },
        onSubmit,
      }),
    );

    await act(async () => {
      await result.current.submit();
    });

    expect(onSubmit).not.toHaveBeenCalled();
  });

  // Finding #4: double-click before setIsSubmitting(true) paints must not fire
  // two concurrent onSubmit calls. The ref-based guard must catch this.
  it("ignores re-entrant submit() calls while already submitting", async () => {
    let resolveFn: (() => void) | undefined;
    const onSubmit = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveFn = resolve;
        }),
    );

    const { result } = renderHook(() =>
      useAuthForm({
        schema,
        defaultValues: { email: "u@test.dev", password: "abcdefgh" },
        onSubmit,
      }),
    );

    let p1: Promise<void> | undefined;
    let p2: Promise<void> | undefined;

    // Call submit() twice in immediate succession (before any re-render)
    act(() => {
      p1 = result.current.submit();
      p2 = result.current.submit();
    });

    // Wait for onSubmit to be called at least once
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());

    // Resolve the in-flight submission
    resolveFn?.();
    await act(async () => {
      await p1;
      await p2;
    });

    // onSubmit must have been called exactly once — the second call was dropped
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("toggles isSubmitting during async onSubmit", async () => {
    let resolveFn: (() => void) | undefined;
    const onSubmit = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveFn = resolve;
        }),
    );

    const { result } = renderHook(() =>
      useAuthForm({
        schema,
        defaultValues: { email: "u@test.dev", password: "abcdefgh" },
        onSubmit,
      }),
    );

    expect(result.current.isSubmitting).toBe(false);

    let submitPromise: Promise<void> | undefined;
    act(() => {
      submitPromise = result.current.submit();
    });

    await waitFor(() => {
      expect(result.current.isSubmitting).toBe(true);
    });

    resolveFn?.();
    await act(async () => {
      await submitPromise;
    });

    expect(result.current.isSubmitting).toBe(false);
  });
});
