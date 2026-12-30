import { Suspense } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";

const { mockReportError } = vi.hoisted(() => ({ mockReportError: vi.fn() }));
vi.mock("@/lib/observability", () => ({ reportError: mockReportError }));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_SITE_URL: "https://app.example.com" } }));

import { ERROR_TEXT } from "@repo/db/errors";
import AppErrorScreen from "@/app/error";
import AuthErrorPage from "@/app/(auth)/error/page";

const RAW = "relation profiles does not exist";

beforeEach(() => vi.clearAllMocks());

describe("app error screen", () => {
  it("offers a retry and a reference that finds the log line, without the raw text", () => {
    const retry = vi.fn();
    render(<AppErrorScreen error={new Error(RAW)} retry={retry} />);

    const reference = screen.getByRole("alert").textContent?.match(/Reference: ([0-9A-F]{8})/)?.[1];
    expect(screen.getByRole("alert")).not.toHaveTextContent(RAW);
    expect(mockReportError).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ reference }),
    );

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledOnce();
  });

  it("shows the digest of a server error, which is what the server log has, and does not report it again", () => {
    render(
      <AppErrorScreen
        error={Object.assign(new Error(RAW), { digest: "123456" })}
        retry={vi.fn()}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Reference: 123456");
    expect(mockReportError).not.toHaveBeenCalled();
  });
});

it("says that the service is unavailable when a guard refused the page for that", () => {
  const redacted = Object.assign(new Error(RAW), { digest: "unavailable" });
  render(<AppErrorScreen error={redacted} retry={vi.fn()} />);

  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Error");
  expect(screen.getByRole("alert")).toHaveTextContent("This service is unavailable");
  expect(screen.getByRole("alert")).not.toHaveTextContent("Reference");
  expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
});

describe("auth error page", () => {
  async function open(params: Record<string, string>) {
    await act(async () => {
      render(
        <Suspense>
          <AuthErrorPage searchParams={Promise.resolve(params)} />
        </Suspense>,
      );
    });
  }

  it.each([
    [{ reason: "oauth-failed" }, "Authentication failed"],
    [{ reason: "signup_disabled" }, ERROR_TEXT.sign_up_closed],
    [{ reason: "otp-failed" }, ERROR_TEXT.link_expired],
    [{ reason: "rate-limited" }, ERROR_TEXT.rate_limited],
    [{ reason: "unavailable" }, ERROR_TEXT.unavailable],
    [{ error_code: "otp_expired", error: "access_denied" }, "has expired"],
    [{ reason: "constructor" }, "Something went wrong"],
    [{ reason: RAW }, "Something went wrong"],
  ])("%o reads as %s", async (params, text) => {
    await open(params);
    const alert = await screen.findByRole("alert");
    expect(screen.getByRole("heading", { level: 1, name: "Error" })).toBeInTheDocument();
    expect(alert).toHaveTextContent(text);
    expect(alert).not.toHaveTextContent(RAW);
  });
});
