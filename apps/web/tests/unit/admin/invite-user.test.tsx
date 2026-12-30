import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";

const { rpc, callFunction, success } = vi.hoisted(() => ({
  rpc: vi.fn(),
  callFunction: vi.fn(),
  success: vi.fn(),
}));

vi.mock("@repo/db", () => ({ createClient: () => ({ rpc }) }));
vi.mock("@repo/db/call-function", () => ({ callFunction }));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/lib/admin/server-actions", () => ({}));
vi.mock("@/components/ui/sonner", () => ({ toast: { success, error: vi.fn() } }));
vi.mock("@/components/admin/edit-user-dialog", () => ({
  EditUserDialog: ({ user }: { user: { email: string } }) => <p>Editing {user.email}</p>,
}));

import { toAppError } from "@repo/db/errors";
import { AdminUsersTable } from "@/components/admin/admin-users-table";
import { TooltipProvider } from "@/components/ui/tooltip";
import { RAW_ADMIN_USER, rawUsersPage } from "../../utils/raw-admin-user";

vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);
Element.prototype.scrollIntoView = vi.fn();
window.matchMedia = vi.fn().mockReturnValue({
  matches: false,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
});

const GUEST = "guest@example.test";
const GUEST_WITH_A_LONGER_ADDRESS = { ...RAW_ADMIN_USER, id: "other", email: `another.${GUEST}` };

const usersFoundBySearch = (...users: object[]) =>
  rpc.mockImplementation(async (_name: string, { p_search }: { p_search: string }) =>
    p_search === "" ? rawUsersPage([]) : rawUsersPage(users),
  );

const refusedWith = (code: string, retryAfter?: number) =>
  callFunction.mockRejectedValue(toAppError({ code, message: "x", retryAfter }));

function openDialog(searchParams = "") {
  render(
    <NuqsTestingAdapter searchParams={searchParams} hasMemory>
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <TooltipProvider>
          <AdminUsersTable currentUserId="me" />
        </TooltipProvider>
      </QueryClientProvider>
    </NuqsTestingAdapter>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Invite a user" }));
}

const write = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const send = () => fireEvent.click(screen.getByRole("button", { name: "Send invitation" }));

function chooseAdmin() {
  fireEvent.keyDown(screen.getByRole("combobox", { name: "Role" }), { key: "Enter" });
  fireEvent.keyDown(screen.getByRole("option", { name: "Admin" }), { key: "Enter" });
}

function invite(email = GUEST) {
  write("Email", email);
  send();
}

beforeEach(() => {
  vi.clearAllMocks();
  usersFoundBySearch();
  callFunction.mockResolvedValue({ data: { id: "invitation" }, error: null });
});

describe("Invite a user", () => {
  it("invites as Standard without another question, says so and closes", async () => {
    openDialog();
    expect(screen.queryByLabelText("Repeat the email")).toBeNull();
    invite();
    await waitFor(() => expect(success).toHaveBeenCalledWith(`Invitation sent to ${GUEST}`));
    expect(callFunction).toHaveBeenCalledExactlyOnceWith("send-app-invitation", {
      email: GUEST,
      app_role: "standard",
    });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("invites an Admin only after a warning and the same address twice", async () => {
    openDialog();
    write("Email", GUEST);
    chooseAdmin();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "An Admin can change every user and setting of the app.",
    );
    send();
    expect(await screen.findByText("Repeat the same address to invite an Admin")).toBeVisible();
    write("Repeat the email", "gest@example.test");
    send();
    expect(await screen.findByText("Repeat the same address to invite an Admin")).toBeVisible();
    expect(callFunction).not.toHaveBeenCalled();

    write("Repeat the email", GUEST.toUpperCase());
    send();
    await waitFor(() =>
      expect(callFunction).toHaveBeenCalledExactlyOnceWith("send-app-invitation", {
        email: GUEST,
        app_role: "admin",
      }),
    );
  });

  it.each([
    ["standard", "Standard"],
    ["admin", "Admin"],
  ])("offers to edit a person who already has an account as %s", async (app_role, label) => {
    refusedWith("INV06");
    usersFoundBySearch(GUEST_WITH_A_LONGER_ADDRESS, {
      ...RAW_ADMIN_USER,
      app_role,
      email: "Guest@example.test",
    });
    openDialog();
    invite();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      `This person already has an account as ${label}. Change their role instead.`,
    );
    fireEvent.click(screen.getByRole("button", { name: "Edit user" }));
    expect(await screen.findByText("Editing Guest@example.test")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Send invitation" })).toBeNull();
  });

  it("shows a deactivated person in the table, where they can be reactivated", async () => {
    refusedWith("INV06");
    usersFoundBySearch({ ...RAW_ADMIN_USER, email: GUEST, is_active: false });
    openDialog("?role=admin&status=active&page=3");
    invite();
    expect(await screen.findByRole("alert")).toHaveTextContent("it is deactivated");
    expect(screen.queryByRole("button", { name: "Edit user" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Show in the table" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("textbox", { name: "Search users" })).toHaveValue(GUEST);
    expect(await screen.findByRole("cell", { name: /Elena.*Deactivated/ })).toBeInTheDocument();
    await waitFor(() =>
      expect(rpc).toHaveBeenLastCalledWith(
        "get_admin_users",
        expect.objectContaining({
          p_search: GUEST,
          p_role: undefined,
          p_status: undefined,
          p_page: 1,
        }),
      ),
    );
  });

  it("offers nothing to an admin who writes their own address", async () => {
    refusedWith("INV06");
    usersFoundBySearch({ ...RAW_ADMIN_USER, id: "me", email: GUEST });
    openDialog();
    invite();
    const warning = await screen.findByRole("alert");
    expect(warning).toHaveTextContent("This is your own address.");
    expect(warning.querySelector("button")).toBeNull();
  });

  it("still says that the account exists when the person cannot be found", async () => {
    refusedWith("INV06");
    usersFoundBySearch(GUEST_WITH_A_LONGER_ADDRESS);
    openDialog();
    invite();
    const warning = await screen.findByRole("alert");
    expect(warning).toHaveTextContent("This person already has an account.");
    expect(warning.querySelector("button")).toBeNull();
  });

  it("removes the warning as soon as the address changes", async () => {
    refusedWith("INV06");
    openDialog();
    invite();
    await screen.findByRole("alert");
    write("Email", "guest2@example.test");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it.each([
    ["INV07", undefined, "This address already has an invitation that still works."],
    ["INV08", 5400, "Try again in 1 hour and 30 minutes."],
    ["INV09", 42, "Try again in 42 seconds."],
    ["app_invitation_not_sent", undefined, "The invitation is saved, but its email did not go out"],
  ])("says why %s was refused and keeps what was written", async (code, retryAfter, text) => {
    refusedWith(code, retryAfter);
    openDialog();
    invite();
    expect(await screen.findByRole("alert")).toHaveTextContent(text);
    expect(screen.getByLabelText("Email")).toHaveValue(GUEST);
    expect(success).not.toHaveBeenCalled();
  });
});
