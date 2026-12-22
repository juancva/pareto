import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { redirect } from "next/navigation";

const { mockVerifyOtp, mockGetUser, mockLogError, mockConfirmAction, consentConfig } = vi.hoisted(
  () => ({
    consentConfig: {
      enabled: true,
      termsVersion: "3.1",
      privacyVersion: "2.0",
      termsUrl: "/legal/terms",
      privacyUrl: "/legal/privacy",
    },
    mockVerifyOtp: vi.fn(),
    mockGetUser: vi.fn(),
    mockLogError: vi.fn(),
    mockConfirmAction: vi.fn(),
  }),
);

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi
    .fn()
    .mockResolvedValue({ auth: { verifyOtp: mockVerifyOtp, getUser: mockGetUser } }),
}));
vi.mock("@/lib/auth/consent-config", () => ({ CONSENT_CONFIG: consentConfig }));
vi.mock("@/lib/env", () => ({ env: { PREVIOUS_TERMS_VERSIONS: "3.0" } }));
vi.mock("@/lib/supabase/service", () => ({ createServiceClient: vi.fn() }));
vi.mock("@/lib/logging", () => ({ logError: mockLogError }));
vi.mock("@/lib/auth/confirm-action", () => ({ confirmEmailLinkAction: mockConfirmAction }));
vi.mock("@/components/auth/auth-split-layout", () => ({
  AuthSplitLayout: ({ children }: { children: React.ReactNode }) => children,
}));

import Page from "@/app/(auth)/confirm/page";

const mockRedirect = vi.mocked(redirect);

const mockLeavePage = vi.fn();
Object.defineProperty(window, "location", { value: { replace: mockLeavePage }, writable: true });

async function openLink(params: Record<string, string | string[]>) {
  render(await Page({ searchParams: Promise.resolve(params) }));
}

function submittedFields(): Record<string, FormDataEntryValue> {
  const form = screen.getByRole("button").closest("form");
  return Object.fromEntries(new FormData(form!));
}

describe("/confirm page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    consentConfig.enabled = true;
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });
    mockRedirect.mockImplementation((url) => {
      throw new Error(String(url));
    });
  });

  it.each([
    ["signup", "Confirm email"],
    ["email", "Confirm email"],
    ["recovery", "Continue"],
    ["invite", "Accept invitation"],
    ["magiclink", "Sign in"],
    ["email_change", "Confirm new email"],
  ])("opening a %s link only shows a button and leaves the code unused", async (type, label) => {
    await openLink({ token_hash: "hash", type });

    expect(screen.getByRole("button", { name: label })).toBeEnabled();
    expect(mockVerifyOtp).not.toHaveBeenCalled();
    expect(mockConfirmAction).not.toHaveBeenCalled();
  });

  it("submits everything the emailed link carried", async () => {
    await openLink({
      token_hash: "hash",
      type: "signup",
      next: "/portal/account",
      consent: "3.1,2.0",
      welcome: "1",
    });

    expect(submittedFields()).toEqual({
      token_hash: "hash",
      type: "signup",
      next: "/portal/account",
      consent: "3.1,2.0",
      welcome: "1",
    });
  });

  it("says that continuing accepts the terms, before it records that they were accepted", async () => {
    await openLink({ token_hash: "hash", type: "signup", consent: "3.1,2.0" });

    expect(screen.getByText(/By continuing, you accept/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Terms of service" })).toHaveAttribute(
      "href",
      "/legal/terms",
    );
    expect(screen.getByRole("link", { name: "Privacy policy" })).toHaveAttribute(
      "href",
      "/legal/privacy",
    );
    expect(submittedFields().consent).toBe("3.1,2.0");
  });

  it("asks for the version it links to when the terms changed after the sign-up", async () => {
    await openLink({ token_hash: "hash", type: "signup", consent: "3.0,2.0" });
    expect(screen.getByText(/By continuing, you accept/)).toBeInTheDocument();
    expect(submittedFields().consent).toBe("3.1,2.0");
  });

  it.each([
    ["the link asks for no consent", { type: "signup" }],
    ["the link names a version never published", { type: "signup", consent: "9.9,2.0" }],
    ["the link is not a sign-up", { type: "magiclink", consent: "3.1,2.0" }],
  ])("mentions no terms when %s", async (_case, params) => {
    await openLink({ token_hash: "hash", ...params });
    expect(screen.queryByText(/you accept/)).not.toBeInTheDocument();
  });

  it("mentions no terms when the app has none", async () => {
    consentConfig.enabled = false;
    await openLink({ token_hash: "hash", type: "signup", consent: "3.1,2.0" });
    expect(screen.queryByText(/you accept/)).not.toBeInTheDocument();
  });

  it("leaves with a full page load, so the browser starts with the new session", async () => {
    mockConfirmAction.mockResolvedValue({ destination: "/portal/dashboard" });
    await openLink({ token_hash: "hash", type: "magiclink" });

    await act(async () => fireEvent.click(screen.getByRole("button")));

    const [, form] = mockConfirmAction.mock.lastCall as [unknown, FormData];
    expect(form.get("token_hash")).toBe("hash");
    expect(mockLeavePage).toHaveBeenCalledExactlyOnceWith("/portal/dashboard");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Continue" })).toHaveAttribute(
      "href",
      "/portal/dashboard",
    );
  });

  it("says the other address must confirm too, and stays on the page", async () => {
    mockConfirmAction.mockResolvedValue({ otherAddressPending: true });
    await openLink({ token_hash: "hash", type: "email_change" });

    await act(async () => fireEvent.click(screen.getByRole("button")));

    expect(screen.getByRole("status")).toHaveTextContent(/link we sent to your other address/i);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(mockLeavePage).not.toHaveBeenCalled();
  });

  it("warns which account is open and that the link may replace it", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { email: "maria@example.com" } }, error: null });
    await openLink({ token_hash: "hash", type: "magiclink" });

    expect(screen.getByRole("alert")).toHaveTextContent(/signed in as maria@example\.com/i);
    expect(screen.getByRole("alert")).toHaveTextContent(/replaces/i);
    expect(mockVerifyOtp).not.toHaveBeenCalled();
  });

  it("drops the warning once the link is confirmed", async () => {
    mockGetUser.mockResolvedValue({ data: { user: { email: "maria@example.com" } }, error: null });
    mockConfirmAction.mockResolvedValue({ destination: "/portal/dashboard" });
    await openLink({ token_hash: "hash", type: "magiclink" });

    await act(async () => fireEvent.click(screen.getByRole("button")));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows no warning when nobody is signed in", async () => {
    await openLink({ token_hash: "hash", type: "magiclink" });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("never forwards an external destination", async () => {
    await openLink({ token_hash: "hash", type: "recovery", next: "https://evil.com" });
    expect(submittedFields().next).toBe("/update-password");
  });

  it.each([
    ["the code is missing", { type: "signup" }],
    ["the type is missing", { token_hash: "hash" }],
    ["the type is unknown", { token_hash: "hash", type: "unknown_type" }],
    ["the code is repeated", { token_hash: ["a", "b"], type: "signup" }],
  ])("redirects to the error page when %s", async (_case, params) => {
    await expect(openLink(params as Record<string, string | string[]>)).rejects.toThrow(
      "/error?reason=invalid-params",
    );
    expect(mockLogError).toHaveBeenCalledOnce();
  });
});
