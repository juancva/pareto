import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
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
import { ERROR_TEXT } from "@repo/db/errors";

function openLogin(search = "") {
  address.search = search;
  render(<LoginForm supportEmail="help@example.test" shownVersions={null} />);
}

function typeCredentials() {
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "maria@example.test" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "Str0ngPass!" } });
}

function logIn() {
  typeCredentials();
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
    typeCredentials();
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
    ["return-url=https://evil.example", "admin", "/admin/dashboard"],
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
    expect(screen.getByRole("button", { name: "Login" })).toBeDisabled();
    fireEvent.blur(screen.getByLabelText("Password"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Password is required");
  });

  it("keeps the email and asks only for the password again", async () => {
    await logInRefusedWith(
      new AuthApiError("Invalid login credentials", 400, "invalid_credentials"),
    );
    expect(screen.getByLabelText("Email")).toHaveValue("maria@example.test");
    expect(screen.getByLabelText("Password")).toHaveValue("");
    expect(screen.getByLabelText("Password")).toHaveFocus();
    expect(screen.getByRole("button", { name: "Login" })).toBeDisabled();
  });

  it("keeps the password when it was not the problem", async () => {
    await logInRefusedWith(new AuthApiError("Too many requests", 429, "over_request_rate_limit"));
    expect(screen.getByLabelText("Password")).toHaveValue("Str0ngPass!");
    expect(screen.getByRole("button", { name: "Login" })).toBeEnabled();
  });

  it("reports a banned account and still answers like a wrong password", async () => {
    const wrong = new AuthApiError("Invalid login credentials", 400, "invalid_credentials");
    const answerToWrongPassword = (await logInRefusedWith(wrong)).textContent;
    cleanup();
    const banned = new AuthApiError("User is banned", 400, "user_banned");
    expect((await logInRefusedWith(banned)).textContent).toBe(answerToWrongPassword);
    expect(screen.getByLabelText("Password")).toHaveValue("");
    expect(reportError).toHaveBeenCalledExactlyOnceWith(
      banned,
      expect.objectContaining({ source: "login", providerCode: "user_banned" }),
    );
  });

  it("says that the email is not confirmed, because Supabase Auth says it only after the right password", async () => {
    const unconfirmed = new AuthApiError("Email not confirmed", 400, "email_not_confirmed");
    expect(await logInRefusedWith(unconfirmed)).toHaveTextContent(ERROR_TEXT.email_not_confirmed);
  });

  it("does not report a wrong password, and has the reset at hand", async () => {
    const wrong = new AuthApiError("Invalid login credentials", 400, "invalid_credentials");
    expect(await logInRefusedWith(wrong)).toHaveTextContent(ERROR_TEXT.invalid_credentials);
    expect(screen.getByRole("link", { name: "Forgot your password?" })).toHaveAttribute(
      "href",
      "/forgot-password",
    );
    expect(reportError).not.toHaveBeenCalled();
  });
});
