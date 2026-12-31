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

const queryClient = new QueryClient();
const dialogOf = (user: AdminUser) => (
  <QueryClientProvider client={queryClient}>
    <ResetPasswordDialog user={user} onClose={onClose} />
  </QueryClientProvider>
);
const openDialog = () => render(dialogOf(USER));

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
  ])("%s: shows why it failed inside the dialog, which stays open", async (name, action) => {
    action.mockResolvedValue(actionFail("email_rate_limited"));
    openDialog();
    fireEvent.click(button(name));

    expect(await screen.findByRole("alert")).toHaveTextContent(/wait about a minute/i);
    expect(button(name)).toBeEnabled();
    expect(action).toHaveBeenCalledExactlyOnceWith({ userId: USER.id });
    expect(reportError).toHaveBeenCalledOnce();
    expect(onClose).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it.each([
    ["the address on the row", USER.email, false],
    ["another address, after the email changed", "maria.new@example.test", true],
  ])("says whose link it is when it belongs to %s", async (_case, email, isWarned) => {
    mockLink.mockResolvedValue(actionOk({ actionLink: "https://example.test/confirm", email }));
    openDialog();
    fireEvent.click(button("Get reset link"));

    expect(await screen.findByLabelText("Recovery link")).toHaveValue(
      "https://example.test/confirm",
    );
    expect(screen.getByRole("alertdialog")).toHaveAccessibleDescription(new RegExp(email));
    const warning = screen.queryByRole("alert");
    expect(warning !== null).toBe(isWarned);
    if (warning) expect(warning).toHaveTextContent(`from ${USER.email} to ${email}`);
  });

  it("names the address that another admin saved, and still warns that it changed since it opened", async () => {
    const email = "maria.new@example.test";
    mockLink.mockResolvedValue(actionOk({ actionLink: "https://example.test/confirm", email }));
    const { rerender } = openDialog();
    rerender(dialogOf({ ...USER, email }));
    expect(screen.getByRole("alertdialog")).toHaveAccessibleDescription(new RegExp(email));

    fireEvent.click(button("Get reset link"));
    expect(await screen.findByRole("alert")).toHaveTextContent(`from ${USER.email} to ${email}`);
  });

  it("copies the link, and says so when the browser does not let it", async () => {
    const actionLink = "https://example.test/confirm";
    const writeText = vi.fn().mockRejectedValueOnce(new Error("denied")).mockResolvedValue(null);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    mockLink.mockResolvedValue(actionOk({ actionLink, email: USER.email }));
    openDialog();
    fireEvent.click(button("Get reset link"));

    fireEvent.click(await screen.findByRole("button", { name: "Copy link" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledOnce());
    fireEvent.click(button("Copy link"));
    expect(await screen.findByRole("button", { name: "Copied" })).toBeVisible();
    expect(writeText.mock.calls).toEqual([[actionLink], [actionLink]]);
    vi.unstubAllGlobals();
  });
});
