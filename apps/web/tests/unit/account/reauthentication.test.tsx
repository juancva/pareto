import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AuthApiError, AuthRetryableFetchError } from "@supabase/supabase-js";

const { mockSignIn, mockUpdateUser, mockSignOut, mockReportError } = vi.hoisted(() => ({
  mockSignIn: vi.fn(),
  mockUpdateUser: vi.fn(),
  mockSignOut: vi.fn(),
  mockReportError: vi.fn(),
}));

vi.mock("@repo/db", () => ({
  createClient: () => ({
    auth: { signInWithPassword: mockSignIn, updateUser: mockUpdateUser, signOut: mockSignOut },
  }),
}));
vi.mock("@/lib/observability", () => ({ reportError: mockReportError }));
vi.mock("@/components/ui/sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { ChangeEmailDialog } from "@/components/account/change-email-dialog";
import { ChangePasswordDialog } from "@/components/account/change-password-dialog";

const onOpenChange = vi.fn();
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

function submitNewPassword() {
  render(<ChangePasswordDialog email="maria@example.test" open onOpenChange={onOpenChange} />);
  type("Current password", "OldPassw0rd");
  type("New password", "NewPassw0rd");
  type("Confirm new password", "NewPassw0rd");
  fireEvent.click(screen.getByRole("button", { name: "Update password" }));
}

function submitNewEmail() {
  render(<ChangeEmailDialog currentEmail="maria@example.test" open onOpenChange={onOpenChange} />);
  type("Current password", "OldPassw0rd");
  type("New email address", "new@example.test");
  fireEvent.click(screen.getByRole("button", { name: "Change email" }));
}

const fieldIsWrong = (label: string) =>
  screen.getByLabelText(label).getAttribute("aria-invalid") === "true";

beforeEach(() => {
  vi.clearAllMocks();
  mockSignIn.mockResolvedValue({ error: null });
  mockUpdateUser.mockResolvedValue({ error: null });
  mockSignOut.mockResolvedValue({ error: null });
});

describe.each([
  ["change password", submitNewPassword],
  ["change email", submitNewEmail],
])("%s: confirming the current password", (_name, submit) => {
  it("offers a way out to a person who has no password or forgot it", () => {
    submit();
    expect(screen.getByRole("link", { name: "Reset it by email" })).toHaveAttribute(
      "href",
      "/forgot-password",
    );
  });

  it("keeps the focus while the reset link is pressed, so no error moves it from under the pointer", () => {
    submit();
    const pressIsAllowedToMoveFocus = fireEvent.mouseDown(
      screen.getByRole("link", { name: "Reset it by email" }),
    );
    expect(pressIsAllowedToMoveFocus).toBe(false);
  });

  it("marks the field when the password is wrong", async () => {
    mockSignIn.mockResolvedValue({ error: new AuthApiError("raw", 400, "invalid_credentials") });
    submit();

    expect(await screen.findByText("Current password is incorrect.")).toBeInTheDocument();
    expect(fieldIsWrong("Current password")).toBe(true);
    expect(screen.getByLabelText("Current password")).toHaveFocus();
    expect(mockUpdateUser).not.toHaveBeenCalled();
  });

  it.each([
    ["too many attempts", new AuthApiError("raw", 429, "over_request_rate_limit"), /too many/i],
    ["a lost connection", new AuthRetryableFetchError("raw", 0), /network error/i],
    ["a deactivated account", new AuthApiError("raw", 400, "user_banned"), /deactivated/i],
    ["an unknown failure", new Error("raw"), /Reference: [0-9A-F]{8}/],
  ])("does not blame the password for %s", async (_what, error, text) => {
    mockSignIn.mockResolvedValue({ error });
    submit();

    expect(await screen.findByRole("alert")).toHaveTextContent(text);
    expect(fieldIsWrong("Current password")).toBe(false);
    expect(mockUpdateUser).not.toHaveBeenCalled();
  });
});

describe("after the current password is confirmed", () => {
  it("sends the current password with the new one, so the server can refuse", async () => {
    submitNewPassword();
    await waitFor(() =>
      expect(mockUpdateUser).toHaveBeenCalledExactlyOnceWith({
        password: "NewPassw0rd",
        current_password: "OldPassw0rd",
      }),
    );
  });

  it.each(["current_password_required", "current_password_invalid"])(
    "marks the current password when the server answers %s",
    async (code) => {
      mockUpdateUser.mockResolvedValue({ error: new AuthApiError("raw", 400, code) });
      submitNewPassword();
      await waitFor(() => expect(fieldIsWrong("Current password")).toBe(true));
      expect(screen.getByLabelText("Current password")).toHaveFocus();
      expect(screen.getByRole("alert")).toHaveTextContent("Current password is incorrect.");
      expect(onOpenChange).not.toHaveBeenCalled();
    },
  );

  it("marks the new password when the server finds it weak", async () => {
    mockUpdateUser.mockResolvedValue({ error: new AuthApiError("raw", 422, "weak_password") });
    submitNewPassword();
    await waitFor(() => expect(fieldIsWrong("New password")).toBe(true));
    expect(screen.getByLabelText("New password")).toHaveFocus();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("closes when the password is changed", async () => {
    submitNewPassword();
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });

  it("marks the new email when another account has it", async () => {
    mockUpdateUser.mockResolvedValue({ error: new AuthApiError("raw", 422, "email_exists") });
    submitNewEmail();
    await waitFor(() => expect(fieldIsWrong("New email address")).toBe(true));
    expect(screen.getByLabelText("New email address")).toHaveFocus();
  });

  it("names both addresses that got a confirmation link", async () => {
    submitNewEmail();
    expect(await screen.findByText("Confirmation sent")).toBeInTheDocument();
    const sent = "We sent a link to new@example.test and another to maria@example.test.";
    expect(screen.getByRole("status")).toHaveTextContent(sent);
    expect(screen.getByRole("dialog")).toHaveAccessibleDescription(expect.stringContaining(sent));
  });
});

it("reports that the other sessions stayed open after a password change", async () => {
  const failure = new AuthApiError("raw", 400, "bad_jwt");
  mockSignOut.mockResolvedValue({ error: failure });
  submitNewPassword();

  await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  expect(mockReportError).toHaveBeenCalledExactlyOnceWith(
    failure,
    expect.objectContaining({ source: "change-password/other-sessions" }),
  );
});
