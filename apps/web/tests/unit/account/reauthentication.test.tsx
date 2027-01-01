import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AuthApiError, AuthRetryableFetchError } from "@supabase/supabase-js";

const { mockSignIn, mockUpdateUser, toastSuccess } = vi.hoisted(() => ({
  mockSignIn: vi.fn(),
  mockUpdateUser: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock("@repo/db", () => ({
  createClient: () => ({
    auth: { signInWithPassword: mockSignIn, updateUser: mockUpdateUser },
  }),
}));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/components/ui/sonner", () => ({ toast: { success: toastSuccess } }));

import { ChangeEmailDialog } from "@/components/account/change-email-dialog";
import { ChangePasswordDialog } from "@/components/account/change-password-dialog";
import { ERROR_TEXT } from "@repo/db/errors";

const onClose = vi.fn();
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

const openNewPassword = () =>
  render(<ChangePasswordDialog email="maria@example.test" onClose={onClose} />);

function submitNewPassword() {
  openNewPassword();
  type("Current password", "OldPassw0rd");
  type("New password", "NewPassw0rd");
  type("Confirm new password", "NewPassw0rd");
  fireEvent.click(screen.getByRole("button", { name: "Update password" }));
}

function submitNewEmail() {
  render(<ChangeEmailDialog currentEmail="maria@example.test" onClose={onClose} />);
  type("Current password", "OldPassw0rd");
  type("New email address", "new@example.test");
  fireEvent.click(screen.getByRole("button", { name: "Change email" }));
}

const fieldIsWrong = (label: string) =>
  screen.getByLabelText(label).getAttribute("aria-invalid") === "true";

const expectProofOfTheAccount = () =>
  expect(mockSignIn).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ email: "maria@example.test", password: "OldPassw0rd" }),
  );

beforeEach(() => {
  vi.clearAllMocks();
  mockSignIn.mockResolvedValue({ error: null });
  mockUpdateUser.mockResolvedValue({ error: null });
});

describe("confirming the current password", () => {
  it("offers a way out to a person who has no password or forgot it, and keeps the focus while it is pressed", () => {
    openNewPassword();
    const reset = screen.getByRole("link", { name: "Reset it by email" });
    expect(reset).toHaveAttribute("href", "/forgot-password");
    const pressIsAllowedToMoveFocus = fireEvent.mouseDown(reset);
    expect(pressIsAllowedToMoveFocus).toBe(false);
  });

  it("changes nothing and cannot be closed while the answer is on its way", async () => {
    mockSignIn.mockReturnValue(new Promise(() => {}));
    submitNewPassword();
    await waitFor(() => expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled());
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).not.toHaveBeenCalled();
    expect(mockUpdateUser).not.toHaveBeenCalled();
  });

  it.each([
    ["change password", "invalid_credentials", submitNewPassword],
    ["change password", "user_not_found", submitNewPassword],
    ["change email", "invalid_credentials", submitNewEmail],
  ])("%s marks the field on %s", async (_dialog, code, submit) => {
    mockSignIn.mockResolvedValue({ error: new AuthApiError("raw", 400, code) });
    submit();

    expect(await screen.findByText(ERROR_TEXT.wrong_current_password)).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(ERROR_TEXT.wrong_current_password);
    expect(screen.getByRole("link", { name: "Reset it by email" })).toBeInTheDocument();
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
    submitNewPassword();

    expect(await screen.findByRole("alert")).toHaveTextContent(text);
    expect(fieldIsWrong("Current password")).toBe(false);
    expect(mockUpdateUser).not.toHaveBeenCalled();
  });
});

describe("after the current password is confirmed", () => {
  it.each(["current_password_required", "current_password_invalid"])(
    "marks the current password when the server answers %s",
    async (code) => {
      mockUpdateUser.mockResolvedValue({ error: new AuthApiError("raw", 400, code) });
      submitNewPassword();
      await waitFor(() => expect(fieldIsWrong("Current password")).toBe(true));
      expect(screen.getByLabelText("Current password")).toHaveFocus();
      expect(screen.getByRole("alert")).toHaveTextContent(ERROR_TEXT.wrong_current_password);
      expect(onClose).not.toHaveBeenCalled();
    },
  );

  it("changes the password of that account with both passwords, closes and says what happened to the other sessions", async () => {
    submitNewPassword();
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expectProofOfTheAccount();
    expect(mockUpdateUser).toHaveBeenCalledExactlyOnceWith({
      password: "NewPassw0rd",
      current_password: "OldPassw0rd",
    });
    expect(toastSuccess).toHaveBeenCalledExactlyOnceWith(
      "Password updated. Your other sessions were logged out.",
    );
  });

  it.each([
    ["another account has it", "email_exists"],
    ["the server cannot read it", "validation_failed"],
  ])("marks the new email when %s", async (_why, code) => {
    mockUpdateUser.mockResolvedValue({ error: new AuthApiError("raw", 422, code) });
    submitNewEmail();
    await waitFor(() => expect(fieldIsWrong("New email address")).toBe(true));
    expect(screen.getByLabelText("New email address")).toHaveFocus();
  });

  it("asks for the new email of that account, and names both addresses that got a confirmation link", async () => {
    submitNewEmail();
    expect(await screen.findByText("Confirmation sent")).toBeInTheDocument();
    expectProofOfTheAccount();
    expect(mockUpdateUser).toHaveBeenCalledExactlyOnceWith({ email: "new@example.test" });
    const sent = "We sent a link to new@example.test and another to maria@example.test.";
    expect(screen.getByRole("status")).toHaveTextContent(sent);
    expect(screen.getByRole("dialog")).toHaveAccessibleDescription(expect.stringContaining(sent));
  });
});
