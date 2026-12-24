import { Suspense } from "react";
import { expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";

vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));

import { ERROR_TEXT } from "@repo/db/errors";
import AuthErrorPage from "@/app/(auth)/error/page";

it.each([
  ["signup_disabled", ERROR_TEXT.sign_up_closed],
  ["otp-failed", ERROR_TEXT.link_expired],
  ["rate-limited", ERROR_TEXT.rate_limited],
  ["unavailable", ERROR_TEXT.unavailable],
])("explains the reason %s", async (reason, text) => {
  await act(async () =>
    render(
      <Suspense>
        <AuthErrorPage searchParams={Promise.resolve({ reason })} />
      </Suspense>,
    ),
  );
  expect(screen.getByRole("alert")).toHaveTextContent(text);
});
