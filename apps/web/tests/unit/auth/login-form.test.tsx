import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AuthApiError } from "@supabase/supabase-js";

const { mockSignIn, mockPush, address, session } = vi.hoisted(() => ({
  mockSignIn: vi.fn(),
  mockPush: vi.fn(),
  address: { search: "" },
  session: { role: "standard" },
}));

vi.mock("@repo/db", () => ({
  createClient: () => ({
    auth: {
      signInWithPassword: mockSignIn,
      getClaims: async () => ({ data: { claims: { app_role: session.role } } }),
    },
  }),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
  useSearchParams: () => new URLSearchParams(address.search),
}));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/components/auth/oauth-buttons", () => ({ OAuthButtons: () => null }));

import { LoginForm } from "@/components/auth/login-form";
import { reportError } from "@/lib/observability";

const FAILED_LOGIN =
  "That email and password didn't work. Try again, or reset your password to get in now.";

function openLogin(search = "") {
  address.search = search;
  render(<LoginForm supportEmail="help@example.test" shownVersions={null} />);
}

function logIn() {
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "maria@example.test" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "Str0ngPass!" } });
  fireEvent.click(screen.getByRole("button", { name: "Login" }));
}

async function logInRefusedWith(error: AuthApiError) {
  mockSignIn.mockResolvedValue({ error });
  openLogin();
  logIn();
  return screen.findByRole("alert");
}

beforeEach(() => vi.clearAllMocks());

describe("the reason in the address", () => {
  it("closes the session of a deactivated account before it asks for a different one", () => {
    openLogin("reason=deactivated");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Login");
    expect(screen.getByRole("link", { name: "Log in with a different account" })).toHaveAttribute(
      "href",
      "/logout",
    );
  });

  it("says that the session ended, above a form that works", () => {
    openLogin("reason=session-ended");
    expect(screen.getByRole("alert")).toHaveTextContent("Your session ended");
    expect(screen.getByRole("button", { name: "Login" })).toBeEnabled();
  });

  it.each(["", "reason=anything", "reason=constructor"])("adds nothing for %j", (search) => {
    openLogin(search);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("an accepted login", () => {
  it.each([
    ["return-url=/portal/team", "standard", "/portal/team"],
    ["return-url=https://evil.example", "standard", "/portal"],
    ["return-url=https://evil.example", "admin", "/admin/dashboard"],
    ["", "admin", "/admin/dashboard"],
    ["return-url=/portal", "admin", "/portal"],
  ])("with %j as %s opens %s", async (search, role, destination) => {
    session.role = role;
    mockSignIn.mockResolvedValue({ error: null });
    openLogin(search);
    logIn();

    await waitFor(() => expect(mockPush).toHaveBeenCalledExactlyOnceWith(destination));
    expect(mockSignIn).toHaveBeenCalledExactlyOnceWith({
      email: "maria@example.test",
      password: "Str0ngPass!",
      options: { captchaToken: undefined },
    });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("can be sent again, because the server may answer with this same page", async () => {
    mockSignIn.mockResolvedValue({ error: null });
    openLogin();
    logIn();
    await waitFor(() => expect(mockPush).toHaveBeenCalledOnce());
    fireEvent.click(await screen.findByRole("button", { name: "Login" }));
    await waitFor(() => expect(mockPush).toHaveBeenCalledTimes(2));
    expect(mockSignIn).toHaveBeenCalledTimes(2);
  });
});

describe("a refused login", () => {
  it("announces the empty password", async () => {
    openLogin();
    fireEvent.click(screen.getByRole("button", { name: "Login" }));
    const refusals = await screen.findAllByRole("alert");
    expect(refusals.map(({ textContent }) => textContent)).toContain("Password is required");
  });

  it("reports a banned account and still answers like a wrong password", async () => {
    const banned = new AuthApiError("User is banned", 400, "user_banned");
    expect(await logInRefusedWith(banned)).toHaveTextContent(FAILED_LOGIN);
    expect(reportError).toHaveBeenCalledExactlyOnceWith(
      banned,
      expect.objectContaining({ source: "login", providerCode: "user_banned" }),
    );
  });

  it.each(["invalid_credentials", "user_not_found", "user_banned"])(
    "says the same for %s, with the reset at hand",
    async (code) => {
      const alert = await logInRefusedWith(new AuthApiError("raw", 400, code));
      expect(alert.textContent).toBe(FAILED_LOGIN);
      expect(screen.getByRole("link", { name: "Forgot your password?" })).toHaveAttribute(
        "href",
        "/forgot-password",
      );
    },
  );

  it("says that the email is not confirmed, because Supabase Auth says it only after the right password", async () => {
    const unconfirmed = new AuthApiError("Email not confirmed", 400, "email_not_confirmed");
    expect(await logInRefusedWith(unconfirmed)).toHaveTextContent(
      "This email is not confirmed yet. Sign up again with it to get a new code.",
    );
  });

  it("does not report a wrong password", async () => {
    const wrong = new AuthApiError("Invalid login credentials", 400, "invalid_credentials");
    expect(await logInRefusedWith(wrong)).toHaveTextContent(FAILED_LOGIN);
    expect(reportError).not.toHaveBeenCalled();
  });
});
