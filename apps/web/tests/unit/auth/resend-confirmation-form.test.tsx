import { Suspense } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { AuthApiError } from "@supabase/supabase-js";

const { mockResend, legal, address } = vi.hoisted(() => ({
  mockResend: vi.fn(),
  legal: { isPublished: false },
  address: { search: "" },
}));

vi.mock("@/components/realtime/legal-pages-refresh", () => ({ LegalPagesRefresh: () => null }));
vi.mock("@repo/db", () => ({ createClient: () => ({ auth: { resend: mockResend } }) }));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_SITE_URL: "https://app.example.com" } }));
vi.mock("@/lib/legal/get-legal-page", () => ({
  getLegalPage: async () => (legal.isPublished ? { version: 1 } : null),
  readLegalPage: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(address.search) }));
vi.mock("@/components/auth/auth-split-layout", () => ({
  AuthSplitLayout: ({ children }: { children: React.ReactNode }) => children,
}));

import AuthErrorPage from "@/app/(auth)/error/page";
import SignUpSuccessPage from "@/app/(auth)/sign-up-success/page";
import { reportError } from "@/lib/observability";

const BUTTON = "Send a new link";

async function openError(reason: string) {
  const view = await act(async () =>
    render(
      <Suspense>
        <AuthErrorPage searchParams={Promise.resolve({ reason })} />
      </Suspense>,
    ),
  );
  return view;
}

function requestLinkFor(email: string) {
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: email } });
  fireEvent.click(screen.getByRole("button", { name: BUTTON }));
}

vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);

function sentLink(): URL {
  return new URL(mockResend.mock.calls[0]![0].options.emailRedirectTo);
}

beforeEach(() => {
  vi.clearAllMocks();
  legal.isPublished = false;
  address.search = "";
});

describe("asking for a new confirmation link", () => {
  it("sends it from the page of an expired confirmation, through /callback", async () => {
    mockResend.mockResolvedValue({ error: null });
    await openError("confirmation-expired");
    expect(screen.getByRole("alert")).toHaveTextContent("has expired");
    requestLinkFor("maria@example.com");

    expect(await screen.findByText(/new link is on its way/)).toBeInTheDocument();
    expect(mockResend).toHaveBeenCalledExactlyOnceWith({
      type: "signup",
      email: "maria@example.com",
      options: {
        emailRedirectTo: expect.stringMatching(/^https:\/\/app\.example\.com\/callback\?/),
      },
    });
    expect(screen.getByRole("button", { name: /Send again in \d+s/ })).toBeDisabled();
  });

  it("answers the same when Supabase refuses the email, and logs the refusal", async () => {
    mockResend.mockResolvedValueOnce({ error: null });
    const first = await openError("confirmation-expired");
    requestLinkFor("maria@example.com");
    await screen.findByText(/new link is on its way/);
    const accepted = first.container.textContent;
    first.unmount();

    mockResend.mockResolvedValueOnce({
      error: new AuthApiError("raw", 429, "over_email_send_rate_limit"),
    });
    const second = await openError("confirmation-expired");
    requestLinkFor("maria@example.com");
    await screen.findByText(/new link is on its way/);

    expect(second.container.textContent).toBe(accepted);
    expect(reportError).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        source: "resend-confirmation",
        providerCode: "over_email_send_rate_limit",
      }),
    );
  });

  it("is offered after signing up, and checks the email first", async () => {
    render(await SignUpSuccessPage());
    requestLinkFor("maria");
    expect(await screen.findByText("Please enter a valid email")).toBeInTheDocument();
    expect(mockResend).not.toHaveBeenCalled();
  });

  it("records the acceptance of the terms only from someone who ticked them", async () => {
    legal.isPublished = true;
    mockResend.mockResolvedValue({ error: null });
    await openError("confirmation-expired");
    requestLinkFor("maria@example.com");
    expect(screen.getByRole("button", { name: BUTTON })).toBeDisabled();
    expect(mockResend).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: BUTTON }));
    await screen.findByText(/new link is on its way/);
    expect(sentLink().searchParams.get("consent")).toBe("1");
  });

  it("asks for the terms that are published while the form is open", async () => {
    const { rerender } = render(await SignUpSuccessPage());
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "maria@example.com" } });
    legal.isPublished = true;
    rerender(await SignUpSuccessPage());
    expect(screen.getByRole("checkbox")).not.toBeChecked();
    expect(screen.getByRole("button", { name: BUTTON })).toBeDisabled();
    expect(screen.getByLabelText("Email")).toHaveValue("maria@example.com");
  });

  it("sends no acceptance when the app has no terms", async () => {
    mockResend.mockResolvedValue({ error: null });
    await openError("confirmation-expired");
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    requestLinkFor("maria@example.com");
    await screen.findByText(/new link is on its way/);
    expect(sentLink().searchParams.has("consent")).toBe(false);
  });

  it.each([
    ["return-url=/portal/team", "/portal/team"],
    ["return-url=https://evil.com", "/portal/dashboard"],
  ])("with %s, the new link leads to %s", async (search, destination) => {
    address.search = search;
    mockResend.mockResolvedValue({ error: null });
    render(await SignUpSuccessPage());
    requestLinkFor("maria@example.com");
    await screen.findByText(/new link is on its way/);
    expect(sentLink().searchParams.get("next")).toBe(destination);
  });

  it("is not offered for a failure that is not a confirmation", async () => {
    await openError("otp-failed");
    expect(screen.queryByRole("button", { name: BUTTON })).not.toBeInTheDocument();
  });
});
