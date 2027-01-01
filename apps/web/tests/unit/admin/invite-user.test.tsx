import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";

const { rpc, callFunction, success } = vi.hoisted(() => ({
  rpc: vi.fn(),
  callFunction: vi.fn(),
  success: vi.fn(),
}));

vi.mock("@repo/db", () => ({ createClient: () => ({ rpc }) }));
vi.mock("@repo/db/call-function", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  callFunction,
}));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/lib/admin/server-actions", () => ({}));
vi.mock("@/components/ui/sonner", () => ({ toast: { success, error: vi.fn() } }));
vi.mock("@/components/admin/edit-user-dialog", () => ({
  EditUserDialog: ({ user }: { user: { email: string; appRole: string } }) => (
    <p>
      Editing {user.email} as {user.appRole}
    </p>
  ),
}));

import { toAppError } from "@repo/db/errors";
import { ManagedUsers } from "@/components/admin/managed-users";
import { TooltipProvider } from "@/components/ui/tooltip";
import { RAW_ADMIN_USER, RAW_APP_INVITATION, rawUsersPage } from "../../utils/raw-admin-user";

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

let pending: () => unknown;
const withdraw = vi.fn();

const usersFoundBySearch = (...users: object[]) =>
  rpc.mockImplementation(async (name: string, args: { p_search: string }) => {
    if (name === "get_app_invitations") return pending();
    if (name === "withdraw_app_invitation") return withdraw(args);
    return args.p_search === "" ? rawUsersPage([]) : rawUsersPage(users);
  });

const invitationOf = (email: string, values: object = {}) => ({
  ...RAW_APP_INVITATION,
  id: `invitation of ${email}`,
  email,
  ...values,
});
const arePending = (...invitations: object[]) => {
  pending = () => rawUsersPage(invitations);
};

const refusedWith = (code: string, retryAfter?: number) =>
  callFunction.mockRejectedValue(toAppError({ code, message: "x", retryAfter }));

let queryClient: QueryClient;
const readAgain = () => act(() => queryClient.invalidateQueries());

function open(searchParams = "") {
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <NuqsTestingAdapter searchParams={searchParams} hasMemory>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <ManagedUsers currentUserId="me" />
        </TooltipProvider>
      </QueryClientProvider>
    </NuqsTestingAdapter>,
  );
}

function openDialog(searchParams = "") {
  open(searchParams);
  fireEvent.click(screen.getByRole("button", { name: "Invite a user" }));
}

const write = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const sendButton = () => screen.getByRole("button", { name: "Send invitation" });
const send = () => fireEvent.click(sendButton());

function chooseRole(name: string) {
  fireEvent.keyDown(screen.getByRole("combobox", { name: "Role" }), { key: "Enter" });
  fireEvent.keyDown(screen.getByRole("option", { name }), { key: "Enter" });
}

const chooseAdmin = () => chooseRole("Admin");

function invite(email = GUEST) {
  write("Email", email);
  send();
}

beforeEach(() => {
  vi.clearAllMocks();
  arePending();
  withdraw.mockReturnValue({ data: null, error: null });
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

  it("sends the name when the admin writes one, and refuses one that is too long", async () => {
    openDialog();
    write("Email", GUEST);
    write("First name", "A".repeat(101));
    expect(sendButton()).toBeDisabled();
    fireEvent.blur(screen.getByLabelText("First name"));
    expect(await screen.findByText("First name must be 100 characters or fewer")).toBeVisible();
    write("First name", " Ana ");
    write("Last name", "Ruiz");
    send();
    await waitFor(() =>
      expect(callFunction).toHaveBeenCalledExactlyOnceWith("send-app-invitation", {
        email: GUEST,
        first_name: "Ana",
        last_name: "Ruiz",
        app_role: "standard",
      }),
    );
  });

  it("invites an Admin only after a warning and the same address twice", async () => {
    openDialog();
    write("Email", GUEST);
    expect(sendButton()).toBeEnabled();
    chooseAdmin();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "An Admin can change every user and setting of the app.",
    );
    expect(sendButton()).toBeDisabled();
    write("Repeat the email", "gest@example.test");
    fireEvent.blur(screen.getByLabelText("Repeat the email"));
    expect(sendButton()).toBeDisabled();
    expect(await screen.findByText("Repeat the same address to invite an Admin")).toBeVisible();
    expect(callFunction).not.toHaveBeenCalled();

    write("Repeat the email", GUEST.toUpperCase());
    write("Email", "gest@example.test");
    expect(await screen.findByText("Repeat the same address to invite an Admin")).toBeVisible();
    write("Email", GUEST);
    await waitFor(() => expect(sendButton()).toBeEnabled());

    chooseRole("Standard");
    write("Email", "gest@example.test");
    chooseAdmin();
    expect(await screen.findByText("Repeat the same address to invite an Admin")).toBeVisible();
    write("Email", GUEST);
    await waitFor(() => expect(sendButton()).toBeEnabled());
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
    expect(
      await screen.findByText(`Editing Guest@example.test as ${app_role}`),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Send invitation" })).toBeNull();
  });

  it("keeps the opened person up to date, also outside the table", async () => {
    refusedWith("INV06");
    usersFoundBySearch({ ...RAW_ADMIN_USER, email: GUEST });
    openDialog();
    invite();
    fireEvent.click(await screen.findByRole("button", { name: "Edit user" }));
    expect(await screen.findByText(`Editing ${GUEST} as standard`)).toBeInTheDocument();
    usersFoundBySearch({ ...RAW_ADMIN_USER, email: GUEST, app_role: "admin" });
    await readAgain();
    expect(await screen.findByText(`Editing ${GUEST} as admin`)).toBeInTheDocument();
  });

  it("does not choose between two people with the same address", async () => {
    refusedWith("INV06");
    const shared = { ...RAW_ADMIN_USER, email: GUEST };
    usersFoundBySearch(shared, { ...shared, id: "left-behind" });
    openDialog();
    invite();
    expect(await screen.findByRole("alert")).toHaveTextContent("More than one user has this");
    expect(screen.queryByRole("button", { name: "Edit user" })).toBeNull();
    expect(screen.getByRole("button", { name: "Show in the table" })).toBeEnabled();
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
    [
      "INV10",
      undefined,
      "This invitation changed meanwhile: it was answered, withdrawn or sent again.",
    ],
    ["INV08", 5400, "Try again in 1 hour and 30 minutes."],
    ["INV09", 42, "Try again in 42 seconds."],
    ["send_failed", undefined, "The invitation is saved, but its email did not go out"],
  ])("says why %s was refused and keeps what was written", async (code, retryAfter, text) => {
    refusedWith(code, retryAfter);
    openDialog();
    invite();
    expect(await screen.findByRole("alert")).toHaveTextContent(text);
    expect(screen.getByLabelText("Email")).toHaveValue(GUEST);
    expect(success).not.toHaveBeenCalled();
  });
});

const REFUSED = { data: null, error: { code: "PGRST000", message: "x" } };
const SENT_AGAIN = { email: GUEST, app_role: "standard", replaces: `invitation of ${GUEST}` };

const sendAgain = () => fireEvent.click(screen.getByRole("button", { name: "Send again" }));

describe("Invite a user who already has a pending invitation", () => {
  it("shows its role and expiry, and sends it again with the role chosen in the dialog", async () => {
    refusedWith("INV07");
    openDialog();
    arePending(invitationOf(GUEST, { app_role: "admin", expires_at: "2099-03-04T12:00:00Z" }));
    invite();
    const warning = await screen.findByRole("alert");
    expect(warning).toHaveTextContent("already has a pending invitation as Admin. It expires Mar");
    expect(warning).toHaveTextContent("2099");
    expect(callFunction).toHaveBeenCalledOnce();

    callFunction.mockResolvedValue({ data: { id: "new" }, error: null });
    sendAgain();
    await waitFor(() => expect(success).toHaveBeenCalledWith(`Invitation sent to ${GUEST}`));
    expect(callFunction).toHaveBeenLastCalledWith("send-app-invitation", SENT_AGAIN);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("keeps the name of the earlier invitation when the admin wrote none", async () => {
    refusedWith("INV07");
    openDialog();
    arePending(invitationOf(GUEST, { first_name: "Ana", last_name: "Ruiz" }));
    invite();
    await screen.findByRole("button", { name: "Send again" });
    sendAgain();
    await waitFor(() =>
      expect(callFunction).toHaveBeenLastCalledWith("send-app-invitation", {
        ...SENT_AGAIN,
        first_name: "Ana",
        last_name: "Ruiz",
      }),
    );
    await waitFor(() => expect(screen.getByLabelText("First name")).toHaveValue(""));
  });

  it("asks to repeat the address before it sends one again as Admin", async () => {
    refusedWith("INV07");
    openDialog();
    arePending(invitationOf(GUEST));
    invite();
    await screen.findByRole("button", { name: "Send again" });
    chooseAdmin();
    sendAgain();
    expect(await screen.findByText("Repeat the same address to invite an Admin")).toBeVisible();
    expect(callFunction).toHaveBeenCalledOnce();

    write("Repeat the email", GUEST);
    send();
    await waitFor(() => expect(callFunction).toHaveBeenCalledTimes(2));
    expect(callFunction.mock.lastCall?.[1]).toEqual({ email: GUEST, app_role: "admin" });

    await waitFor(() => expect(screen.getByRole("button", { name: "Send again" })).toBeEnabled());
    callFunction.mockResolvedValue({ data: { id: "new" }, error: null });
    sendAgain();
    await waitFor(() => expect(success).toHaveBeenCalledWith(`Invitation sent to ${GUEST}`));
    expect(callFunction).toHaveBeenLastCalledWith("send-app-invitation", {
      ...SENT_AGAIN,
      app_role: "admin",
    });
  });

  it("lets the person send again after a failed email, and after the minute", async () => {
    openDialog();
    arePending(invitationOf(GUEST));
    refusedWith("send_failed");
    invite();
    expect(await screen.findByText(/its email did not go out/)).toBeVisible();
    await screen.findByText(/already has a pending invitation as Standard/);

    refusedWith("INV09", 42);
    sendAgain();
    expect(await screen.findByText(/Try again in 42 seconds/)).toBeVisible();
    callFunction.mockResolvedValue({ data: { id: "new" }, error: null });
    sendAgain();
    await waitFor(() => expect(success).toHaveBeenCalledOnce());
    expect(callFunction).toHaveBeenLastCalledWith("send-app-invitation", SENT_AGAIN);
  });

  it("sends again the invitation on the screen, also after another admin changed it", async () => {
    refusedWith("INV07");
    openDialog();
    arePending(invitationOf(GUEST));
    invite();
    await screen.findByText(/already has a pending invitation as Standard/);
    refusedWith("INV10");
    arePending(invitationOf(GUEST, { id: "sent by another admin", app_role: "admin" }));
    sendAgain();
    expect(await screen.findByText(/changed meanwhile/)).toBeVisible();
    expect(callFunction).toHaveBeenLastCalledWith("send-app-invitation", SENT_AGAIN);

    await screen.findByText(/already has a pending invitation as Admin/);
    sendAgain();
    await waitFor(() =>
      expect(callFunction).toHaveBeenLastCalledWith("send-app-invitation", {
        ...SENT_AGAIN,
        replaces: "sent by another admin",
      }),
    );
  });

  it("does not offer to replace an invitation that cannot be read", async () => {
    refusedWith("INV07");
    openDialog();
    pending = () => REFUSED;
    invite();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "already has a pending invitation, but it could not be loaded",
    );
    expect(screen.queryByRole("button", { name: "Send again" })).toBeNull();
  });

  it("stops warning when the invitation closes meanwhile", async () => {
    refusedWith("INV07");
    openDialog();
    arePending(invitationOf(GUEST));
    invite();
    await screen.findByRole("button", { name: "Send again" });
    arePending();
    await readAgain();
    await waitFor(() => expect(screen.queryByRole("button", { name: "Send again" })).toBeNull());
  });
});

describe("Pending invitations", () => {
  const PENDING_TAB = "?people=pending";
  const row = (email: string) => screen.getByRole("row", { name: new RegExp(email) });
  const choose = async (email: string, action: string) => {
    fireEvent.keyDown(await screen.findByRole("button", { name: `Actions for ${email}` }), {
      key: "Enter",
    });
    fireEvent.click(screen.getByRole("menuitem", { name: action }));
  };

  afterEach(() => vi.useRealTimers());

  it("counts them in the tab, and keeps the search and filters of Users between tabs", async () => {
    arePending(invitationOf(GUEST), invitationOf("late@example.test", { is_usable: false }));
    open("?role=admin");
    const tab = await screen.findByRole("tab", { name: "Pending invitations 2" });
    fireEvent.change(screen.getByRole("textbox", { name: "Search users" }), {
      target: { value: "elena" },
    });
    fireEvent.mouseDown(tab);
    await waitFor(() => expect(tab).toHaveAttribute("aria-selected", "true"));
    expect(row(GUEST)).toHaveTextContent(/Expires Jan 1, 2099.*Standard/);
    expect(row("late@example.test")).toHaveTextContent("No longer works. Send it again.");
    expect(screen.queryByRole("textbox", { name: "Search users" })).toBeNull();

    fireEvent.mouseDown(screen.getByRole("tab", { name: "Users" }));
    expect(await screen.findByRole("textbox", { name: "Search users" })).toHaveValue("elena");
    expect(screen.getByRole("combobox", { name: "Filter by role" })).toHaveTextContent("Admin");
  });

  it("changes when the server says so, without the person doing anything", async () => {
    arePending(invitationOf(GUEST));
    open(PENDING_TAB);
    await screen.findByText(GUEST);
    arePending();
    await readAgain();
    expect(await screen.findByText("No pending invitations", { selector: "td *" })).toBeVisible();
    expect(screen.getByRole("tab", { name: "Pending invitations" })).toBeInTheDocument();
    const [, inTheEmptyTable] = screen.getAllByRole("button", { name: "Invite a user" });
    fireEvent.click(inTheEmptyTable!);
    expect(await screen.findByRole("dialog", { name: "Invite a user" })).toBeVisible();
  });

  it("says when each one was sent and when it expires, each in its own column", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date("2026-12-31T12:00:00Z") });
    arePending(
      invitationOf(GUEST, {
        created_at: "2026-12-31T09:00:00Z",
        expires_at: "2027-01-07T09:00:00Z",
      }),
    );
    open(PENDING_TAB);
    await screen.findByText(GUEST);
    expect(within(row(GUEST)).getByRole("cell", { name: "3 hours ago" })).toBeVisible();
    expect(within(row(GUEST)).getByRole("cell", { name: /^Jan 7, 2027/ })).toBeVisible();
  });

  it("stops saying that one works when its time passes", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const inTwoMinutes = new Date(Date.now() + 120_000).toISOString();
    arePending(invitationOf(GUEST, { expires_at: inTwoMinutes }));
    open(PENDING_TAB);
    await screen.findByText(GUEST);
    expect(row(GUEST)).toHaveTextContent("Expires");
    await act(() => vi.advanceTimersByTimeAsync(180_000));
    expect(row(GUEST)).toHaveTextContent("No longer works. Send it again.");
  });

  it("invites from this tab, and starts empty", async () => {
    open(PENDING_TAB);
    fireEvent.click(screen.getByRole("button", { name: "Invite a user" }));
    expect(await screen.findByLabelText("Email")).toHaveValue("");
  });

  it("sends one again with the role chosen at that moment", async () => {
    arePending(invitationOf(GUEST, { app_role: "admin" }));
    open(PENDING_TAB);
    await choose(GUEST, "Send again");
    const dialog = within(await screen.findByRole("dialog", { name: "Send invitation again" }));
    expect(dialog.getByLabelText("Email")).toHaveValue(GUEST);
    expect(dialog.getByLabelText("Email")).toHaveAttribute("readonly");
    expect(dialog.getByRole("button", { name: "Send again" })).toBeDisabled();
    write("Repeat the email", GUEST);
    fireEvent.click(dialog.getByRole("button", { name: "Send again" }));
    await waitFor(() =>
      expect(callFunction).toHaveBeenCalledExactlyOnceWith("send-app-invitation", {
        ...SENT_AGAIN,
        app_role: "admin",
      }),
    );
  });

  it("opens the invitation from its row, with the name it carries", async () => {
    arePending(invitationOf(GUEST, { first_name: "Ana", last_name: "Ruiz" }));
    open(PENDING_TAB);
    fireEvent.click(await screen.findByRole("button", { name: "Ana Ruiz" }));
    const dialog = within(await screen.findByRole("dialog", { name: "Send invitation again" }));
    expect(dialog.getByLabelText("First name")).toHaveValue("Ana");
    expect(dialog.getByLabelText("Last name")).toHaveValue("Ruiz");
    expect(dialog.getByLabelText("Email")).toHaveValue(GUEST);
  });

  it("never replaces the invitation that another admin sent while the dialog was open", async () => {
    arePending(invitationOf(GUEST));
    refusedWith("INV10");
    open(PENDING_TAB);
    await choose(GUEST, "Send again");
    const dialog = within(await screen.findByRole("dialog", { name: "Send invitation again" }));
    arePending(invitationOf(GUEST, { id: "sent by another admin", app_role: "admin" }));
    await readAgain();
    await screen.findAllByText("Admin", { selector: "[data-slot=badge]" });
    fireEvent.click(dialog.getByRole("button", { name: "Send again" }));
    expect(await dialog.findByRole("alert")).toHaveTextContent(
      "This invitation changed meanwhile: it was answered, withdrawn or sent again.",
    );
    expect(callFunction).toHaveBeenCalledExactlyOnceWith("send-app-invitation", SENT_AGAIN);
    expect(success).not.toHaveBeenCalled();
  });

  it("says when the email did not go out again, and lists the invitation that was saved", async () => {
    arePending(invitationOf(GUEST, { is_usable: false }));
    callFunction.mockImplementation(async () => {
      arePending(invitationOf(GUEST, { id: "new", expires_at: "2099-03-04T12:00:00Z" }));
      throw toAppError({ code: "send_failed", message: "x" });
    });
    open(PENDING_TAB);
    await choose(GUEST, "Send again");
    fireEvent.click(await screen.findByRole("button", { name: "Send again" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "any earlier link stopped working. Send it again.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(await screen.findByRole("cell", { name: /Expires Mar 4, 2099/ })).toHaveTextContent(
      GUEST,
    );
  });

  it("offers to edit a person who got an account meanwhile", async () => {
    arePending(invitationOf(GUEST));
    refusedWith("INV06");
    usersFoundBySearch({ ...RAW_ADMIN_USER, email: GUEST });
    open(PENDING_TAB);
    await choose(GUEST, "Send again");
    fireEvent.click(await screen.findByRole("button", { name: "Send again" }));
    fireEvent.click(await screen.findByRole("button", { name: "Edit user" }));
    expect(await screen.findByText(`Editing ${GUEST} as standard`)).toBeInTheDocument();
  });

  it("goes to the Users tab to show a deactivated person who was invited from here", async () => {
    refusedWith("INV06");
    usersFoundBySearch({ ...RAW_ADMIN_USER, email: GUEST, is_active: false });
    openDialog(PENDING_TAB);
    invite();
    fireEvent.click(await screen.findByRole("button", { name: "Show in the table" }));
    expect(await screen.findByRole("textbox", { name: "Search users" })).toHaveValue(GUEST);
  });

  it("withdraws only after asking", async () => {
    arePending(invitationOf(GUEST));
    open(PENDING_TAB);
    await choose(GUEST, "Withdraw invitation");
    const question = within(await screen.findByRole("alertdialog"));
    expect(screen.getByRole("alertdialog")).toHaveTextContent(
      `The link sent to ${GUEST} stops working.`,
    );
    expect(withdraw).not.toHaveBeenCalled();
    fireEvent.click(question.getByRole("button", { name: "Withdraw" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(withdraw).toHaveBeenCalledExactlyOnceWith({
      p_invitation_id: `invitation of ${GUEST}`,
    });
  });

  it("stops asking to withdraw an invitation that another admin replaced, and does not ask about the new one", async () => {
    arePending(invitationOf(GUEST));
    open(PENDING_TAB);
    await choose(GUEST, "Withdraw invitation");
    await screen.findByRole("alertdialog");
    arePending(invitationOf(GUEST, { id: "sent again by another admin", app_role: "admin" }));
    await readAgain();
    await screen.findAllByText("Admin", { selector: "[data-slot=badge]" });
    expect(screen.queryByRole("alertdialog")).toBeNull();

    arePending(invitationOf(GUEST));
    await readAgain();
    await screen.findAllByText("Standard", { selector: "[data-slot=badge]" });
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(withdraw).not.toHaveBeenCalled();
  });

  it("keeps asking when the invitations cannot be read again", async () => {
    arePending(invitationOf(GUEST));
    open(PENDING_TAB);
    await choose(GUEST, "Withdraw invitation");
    await screen.findByRole("alertdialog");
    pending = () => REFUSED;
    await readAgain();
    expect(await screen.findByText(/^Could not refresh the invitations/)).toBeInTheDocument();
    expect(screen.getByRole("alertdialog")).toHaveTextContent(GUEST);
  });

  it("says why it could not withdraw an invitation that was answered meanwhile", async () => {
    arePending(invitationOf(GUEST));
    withdraw.mockImplementation(() => {
      arePending();
      return { data: null, error: { code: "INV10", message: "x" } };
    });
    open(PENDING_TAB);
    await choose(GUEST, "Withdraw invitation");
    const question = within(await screen.findByRole("alertdialog"));
    fireEvent.click(question.getByRole("button", { name: "Withdraw" }));
    expect(await question.findByRole("alert")).toHaveTextContent(
      "This invitation changed meanwhile: it was answered, withdrawn or sent again.",
    );
    await waitFor(() => expect(screen.queryByText(GUEST, { selector: "td *" })).toBeNull());
    expect(screen.getByRole("alertdialog")).toHaveTextContent("This invitation changed meanwhile");
    expect(success).not.toHaveBeenCalled();
  });

  it("searches from the first page", async () => {
    pending = () => rawUsersPage([invitationOf(GUEST)], 11);
    open(`${PENDING_TAB}&pending-page=2`);
    expect(await screen.findByText(GUEST)).toBeVisible();
    const pagesRead = (search: string) =>
      rpc.mock.calls
        .filter(([name, args]) => name === "get_app_invitations" && args.p_search === search)
        .map(([, args]) => args.p_page);
    expect(pagesRead("")).toContain(2);
    fireEvent.change(screen.getByRole("textbox", { name: "Search invitations" }), {
      target: { value: "guest" },
    });
    await waitFor(() => expect(pagesRead("guest")).toEqual([1]));
  });

  it("says when they cannot be read, and tries again", async () => {
    pending = () => REFUSED;
    open(PENDING_TAB);
    expect(await screen.findByText("Could not load the invitations")).toBeVisible();
    arePending(invitationOf(GUEST));
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText(GUEST)).toBeVisible();
  });
});
