import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import { z } from "zod/v4";

vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));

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
        source: "test-form",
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

  it("shows the text of the code on the form, never the raw text of the provider", async () => {
    const error = Object.assign(new Error("raw provider text"), { code: "invalid_credentials" });
    const onSubmit = vi.fn().mockRejectedValue(error);
    const { result } = renderHook(() => {
      const hook = useAuthForm({
        source: "test-form",
        schema,
        defaultValues: { email: "u@test.dev", password: "abcdefgh" },
        onSubmit,
      });
      void hook.form.formState.errors;
      return hook;
    });

    await act(async () => {
      await result.current.submit();
    });

    expect(result.current.form.formState.errors.root?.message).toBe("Invalid email or password.");
  });

  it("does NOT call onSubmit when schema validation fails", async () => {
    const onSubmit = vi.fn();
    const { result } = renderHook(() =>
      useAuthForm({
        source: "test-form",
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
        source: "test-form",
        schema,
        defaultValues: { email: "u@test.dev", password: "abcdefgh" },
        onSubmit,
      }),
    );

    let p1: Promise<void> | undefined;
    let p2: Promise<void> | undefined;

    act(() => {
      p1 = result.current.submit();
      p2 = result.current.submit();
    });

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());

    resolveFn?.();
    await act(async () => {
      await p1;
      await p2;
    });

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
        source: "test-form",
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
