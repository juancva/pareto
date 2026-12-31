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

const WRONG_OR_PAUSED =
  "This password didn't work. It may be wrong, or paused for a while after too many wrong tries.";

const onClose = vi.fn();
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

function submitNewPassword() {
  render(<ChangePasswordDialog email="maria@example.test" onClose={onClose} />);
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

beforeEach(() => {
  vi.clearAllMocks();
  mockSignIn.mockResolvedValue({ error: null });
  mockUpdateUser.mockResolvedValue({ error: null });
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

  it("cannot be closed while the answer is on its way", async () => {
    mockSignIn.mockReturnValue(new Promise(() => {}));
    submit();
    await waitFor(() => expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled());
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).not.toHaveBeenCalled();
  });

  it.each(["invalid_credentials", "user_not_found"])("marks the field on %s", async (code) => {
    mockSignIn.mockResolvedValue({ error: new AuthApiError("raw", 400, code) });
    submit();

    expect(await screen.findByText(WRONG_OR_PAUSED)).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(WRONG_OR_PAUSED);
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
      expect(screen.getByRole("alert")).toHaveTextContent(WRONG_OR_PAUSED);
      expect(onClose).not.toHaveBeenCalled();
    },
  );

  it("marks the new password when the server finds it weak", async () => {
    mockUpdateUser.mockResolvedValue({ error: new AuthApiError("raw", 422, "weak_password") });
    submitNewPassword();
    await waitFor(() => expect(fieldIsWrong("New password")).toBe(true));
    expect(screen.getByLabelText("New password")).toHaveFocus();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("closes when the password is changed, and says what happened to the other sessions", async () => {
    submitNewPassword();
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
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

  it("names both addresses that got a confirmation link", async () => {
    submitNewEmail();
    expect(await screen.findByText("Confirmation sent")).toBeInTheDocument();
    const sent = "We sent a link to new@example.test and another to maria@example.test.";
    expect(screen.getByRole("status")).toHaveTextContent(sent);
    expect(screen.getByRole("dialog")).toHaveAccessibleDescription(expect.stringContaining(sent));
  });
});
