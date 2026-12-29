import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import { z } from "zod/v4";

vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));

import { AuthApiError } from "@supabase/supabase-js";
import { reportError } from "@/lib/observability";
import { useSubmitForm } from "@/lib/forms/use-submit-form";

const schema = z.object({
  email: z.email(),
  password: z.string().min(8),
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe("useSubmitForm", () => {
  it("calls onSubmit with valid values and resolves cleanly", async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const { result } = renderHook(() =>
      useSubmitForm({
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
    expect(onSubmit).toHaveBeenCalledWith({ email: "u@test.dev", password: "abcdefgh" });
    expect(result.current.form.formState.errors.root).toBeUndefined();
  });

  it("shows the text of the code on the form, never the raw text of the provider", async () => {
    const error = Object.assign(new Error("raw provider text"), { code: "invalid_credentials" });
    const onSubmit = vi.fn().mockRejectedValue(error);
    const { result } = renderHook(() => {
      const hook = useSubmitForm({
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
      useSubmitForm({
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
      useSubmitForm({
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
      useSubmitForm({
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

  const openForm = (
    onSubmit: () => Promise<"leaving" | void>,
    options: { source?: string; fieldOf?: { weak_password: "password" } } = {},
  ) =>
    renderHook(() => {
      const hook = useSubmitForm({
        schema,
        defaultValues: { email: "u@test.dev", password: "abcdefgh" },
        onSubmit,
        ...options,
      });
      void hook.form.formState.errors;
      return hook;
    }).result;

  it("puts a refusal on the field it is about, under its code", async () => {
    const refusal = new AuthApiError("raw", 422, "weak_password");
    const opened = openForm(() => Promise.reject(refusal), {
      source: "test-form",
      fieldOf: { weak_password: "password" },
    });
    await act(() => opened.current.submit());

    const { errors } = opened.current.form.formState;
    expect(errors.password).toMatchObject({
      type: "weak_password",
      message: expect.stringMatching(/^Password must be/),
    });
    expect(errors.root).toBeUndefined();
  });

  it("shows the reference that it reports", async () => {
    const opened = openForm(() => Promise.reject(new Error("raw")), { source: "test-form" });
    await act(() => opened.current.submit());

    expect(reportError).toHaveBeenCalledOnce();
    const { reference } = vi.mocked(reportError).mock.calls[0]?.[1] as { reference: string };
    expect(opened.current.form.formState.errors.root?.message).toContain(reference);
  });

  it("reports nothing without a source, because the mutation already did", async () => {
    const opened = openForm(() => Promise.reject(new Error("raw")));
    await act(() => opened.current.submit());

    expect(reportError).not.toHaveBeenCalled();
    expect(opened.current.form.formState.errors.root?.message).toBe(
      "Something went wrong. Please try again.",
    );
  });

  it("stays busy while the next page loads", async () => {
    const onSubmit = vi.fn(async () => "leaving" as const);
    const opened = openForm(onSubmit);
    await act(() => opened.current.submit());
    await act(() => opened.current.submit());

    expect(opened.current.isSubmitting).toBe(true);
    expect(onSubmit).toHaveBeenCalledOnce();
  });
});
