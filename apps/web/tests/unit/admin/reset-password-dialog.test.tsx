import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { actionFail, actionOk, type ActionResult } from "@/lib/actions/types";
import type { AdminUser } from "@repo/hooks";

const { mockSend, mockLink } = vi.hoisted(() => ({ mockSend: vi.fn(), mockLink: vi.fn() }));

vi.mock("@repo/db", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/components/ui/sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/admin/server-actions", () => ({
  sendPasswordResetEmailAction: mockSend,
  generateRecoveryLinkAction: mockLink,
}));

import { reportError } from "@/lib/observability";
import { toast } from "@/components/ui/sonner";
import { ResetPasswordDialog } from "@/components/admin/reset-password-dialog";

const USER = { id: "u1", email: "maria@example.test", firstName: "Maria" } as AdminUser;

const onClose = vi.fn();
const button = (name: string) => screen.getByRole("button", { name });

function openDialog() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ResetPasswordDialog user={USER} onClose={onClose} />
    </QueryClientProvider>,
  );
}

beforeEach(() => vi.clearAllMocks());

describe("ResetPasswordDialog", () => {
  it("stays open while the email is being sent, and closes when it was", async () => {
    let answer!: (result: ActionResult<{ email: string }>) => void;
    mockSend.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    openDialog();
    fireEvent.click(button("Send reset email"));

    expect(await screen.findByRole("button", { name: /sending/i })).toBeDisabled();
    expect(onClose).not.toHaveBeenCalled();

    await act(async () => answer(actionOk({ email: "maria.new@example.test" })));
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(toast.success).toHaveBeenCalledExactlyOnceWith(
      "Password reset email sent to maria.new@example.test",
    );
  });

  it.each([
    ["Send reset email", mockSend],
    ["Get reset link", mockLink],
  ])("%s: names the user by id, because the email on screen can be old", async (name, action) => {
    action.mockResolvedValue(actionFail("unexpected"));
    openDialog();
    fireEvent.click(button(name));

    await waitFor(() => expect(action).toHaveBeenCalledExactlyOnceWith({ userId: USER.id }));
  });

  it.each([
    ["Send reset email", mockSend],
    ["Get reset link", mockLink],
  ])("%s: shows why it failed inside the dialog, which stays open", async (name, action) => {
    action.mockResolvedValue(actionFail("email_rate_limited"));
    openDialog();
    fireEvent.click(button(name));

    expect(await screen.findByRole("alert")).toHaveTextContent(/wait about a minute/i);
    expect(button(name)).toBeEnabled();
    expect(onClose).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it.each([
    ["Send reset email", mockSend],
    ["Get reset link", mockLink],
  ])("%s: shows the reference that was reported when the call is lost", async (name, action) => {
    action.mockRejectedValue(new Error("lost"));
    openDialog();
    fireEvent.click(button(name));

    const alert = await screen.findByRole("alert");
    expect(reportError).toHaveBeenCalledOnce();
    const reference = vi.mocked(reportError).mock.calls[0]?.[1]?.reference;
    expect(reference).toEqual(expect.any(String));
    expect(alert).toHaveTextContent(`Reference: ${reference}`);
  });

  it.each([
    ["Send reset email", mockSend, "Sending..."],
    ["Get reset link", mockLink, "Generating..."],
  ])("%s: its button says that it is working", async (name, action, busyName) => {
    action.mockReturnValue(new Promise(() => {}));
    openDialog();
    fireEvent.click(button(name));
    expect(await screen.findByRole("button", { name: busyName })).toBeDisabled();
  });

  it.each([
    ["the address on the row", USER.email, false],
    ["another address, after the email changed", "maria.new@example.test", true],
  ])("says whose link it is when it belongs to %s", async (_case, email, isWarned) => {
    mockLink.mockResolvedValue(actionOk({ actionLink: "https://example.test/confirm", email }));
    openDialog();
    fireEvent.click(button("Get reset link"));

    await screen.findByLabelText("Recovery link");
    expect(screen.getByRole("alertdialog")).toHaveAccessibleDescription(new RegExp(email));
    const warning = screen.queryByRole("alert");
    expect(warning !== null).toBe(isWarned);
    if (warning) expect(warning).toHaveTextContent(`from ${USER.email} to ${email}`);
  });
});
