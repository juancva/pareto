import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { actionFail, actionOk, type ActionResult } from "@/lib/actions/types";
import type { AdminUser } from "@repo/hooks";

const mockSend = vi.hoisted(() => vi.fn());

vi.mock("@repo/db", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/components/ui/sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/admin/server-actions", () => ({
  sendPasswordResetEmailAction: mockSend,
}));

import { reportError } from "@/lib/observability";
import { toast } from "@/components/ui/sonner";
import { ResetPasswordDialog } from "@/components/admin/reset-password-dialog";

const USER = { id: "u1", email: "maria@example.test", firstName: "Maria" } as AdminUser;

const onClose = vi.fn();
const button = (name: string) => screen.getByRole("button", { name });

const queryClient = new QueryClient();
const openDialog = () =>
  render(
    <QueryClientProvider client={queryClient}>
      <ResetPasswordDialog user={USER} onClose={onClose} />
    </QueryClientProvider>,
  );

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

  it("shows why it failed inside the dialog, which stays open", async () => {
    mockSend.mockResolvedValue(actionFail("email_rate_limited"));
    openDialog();
    fireEvent.click(button("Send reset email"));

    expect(await screen.findByRole("alert")).toHaveTextContent(/wait about a minute/i);
    expect(button("Send reset email")).toBeEnabled();
    expect(mockSend).toHaveBeenCalledExactlyOnceWith({ userId: USER.id });
    expect(reportError).toHaveBeenCalledOnce();
    expect(onClose).not.toHaveBeenCalled();
    expect(toast.error).not.toHaveBeenCalled();
  });
});
