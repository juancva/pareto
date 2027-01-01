import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";

const { mockRpc, ADMIN } = vi.hoisted(() => ({
  mockRpc: vi.fn(),
  ADMIN: "11111111-1111-4111-8111-111111111111",
}));

vi.mock("@repo/db", () => ({
  createClient: () => ({
    rpc: withOnePendingInvitation(mockRpc),
    channel: () => ({ on: vi.fn().mockReturnThis(), subscribe: vi.fn().mockReturnThis() }),
    removeChannel: vi.fn(),
    auth: {
      getClaims: () => Promise.resolve({ data: { claims: { sub: ADMIN } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: vi.fn() } } }),
    },
  }),
}));
vi.mock("@repo/storage", () => ({ uploadAvatar: vi.fn() }));
vi.mock("@/lib/admin/server-actions", () => ({}));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/components/ui/sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

import { toast } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ManagedUsers } from "@/components/admin/managed-users";
import { RAW_ADMIN_USER, rawUsersPage, withOnePendingInvitation } from "../../utils/raw-admin-user";

const user = (id: string, email: string) => ({
  ...RAW_ADMIN_USER,
  id,
  email,
  app_role: id === ADMIN ? "admin" : "standard",
});

type Answer = { data: unknown; error: unknown };
let deactivate: () => Promise<Answer>;
const reactivate = vi.fn();
let shownRow: ReturnType<typeof user>;
let queryClient: QueryClient;

async function anotherAdminChanges(change: {
  email?: string;
  is_active?: boolean;
  updated_at?: string;
}) {
  shownRow = { ...shownRow, ...change };
  await act(() => queryClient.invalidateQueries());
}

let leftTheList = false;
const matches = (args: object) =>
  !leftTheList || Reflect.get(args, "p_search") === RAW_ADMIN_USER.public_id;

function openTableOf(row: ReturnType<typeof user>) {
  shownRow = row;
  queryClient = new QueryClient();
  mockRpc.mockImplementation((name: string, args: object) => {
    if (name === "get_my_actor_id") return Promise.resolve({ data: ADMIN, error: null });
    if (name === "reactivate_user") return reactivate(args);
    return name === "deactivate_user"
      ? deactivate()
      : Promise.resolve(rawUsersPage(matches(args) ? [shownRow] : []));
  });
  render(
    <NuqsTestingAdapter>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <ManagedUsers currentUserId={ADMIN} />
        </TooltipProvider>
      </QueryClientProvider>
    </NuqsTestingAdapter>,
  );
}

async function choose(action: string) {
  const [menu] = await screen.findAllByRole("button", { name: /^Actions for/ });
  if (!menu) throw new Error("the table has no row actions");
  fireEvent.keyDown(menu, { key: "Enter" });
  fireEvent.click(await screen.findByRole("menuitem", { name: action }));
}

async function askTo(verb: "Deactivate" | "Reactivate") {
  await choose(verb);
  await screen.findByRole("button", { name: verb });
}
const askToDeactivate = () => askTo("Deactivate");

const confirm = () => fireEvent.click(screen.getByRole("button", { name: "Deactivate" }));

const refuse = (code: string) => () =>
  Promise.resolve({ data: null, error: { code, message: "raw sql text" } });

beforeEach(() => {
  vi.clearAllMocks();
  leftTheList = false;
});

describe("deactivating a user from the table", () => {
  it.each([
    ["a user the admin may not touch", "u2", "42501", "You don't have permission"],
    ["a server that is down", "u2", "PGRST000", "This service is unavailable"],
  ])("shows the reason inside the dialog for %s", async (_what, id, code, reason) => {
    deactivate = refuse(code);
    openTableOf(user(id, "maria@example.test"));
    await askToDeactivate();
    confirm();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(reason);
    expect(alert).not.toHaveTextContent("raw");
    expect(screen.getByRole("button", { name: "Deactivate" })).toBeEnabled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("stays open while it works, and closes when it is done", async () => {
    let answer!: (value: Answer) => void;
    deactivate = () => new Promise((resolve) => (answer = resolve));
    openTableOf(user("u2", "maria@example.test"));
    await askToDeactivate();
    confirm();

    expect(await screen.findByRole("button", { name: "Processing..." })).toBeDisabled();
    await act(async () => answer({ data: { status: "ok", user_id: "u2" }, error: null }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("User deactivated"));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("names the current email of the person when it changes meanwhile", async () => {
    openTableOf(user("u2", "maria@example.test"));
    await askToDeactivate();
    await anotherAdminChanges({ email: "maria.new@example.test" });
    await waitFor(() =>
      expect(screen.getByRole("alertdialog")).toHaveTextContent(
        "Deactivate maria.new@example.test?",
      ),
    );
  });

  it("resets the password of the address that the person has now", async () => {
    openTableOf(user("u2", "maria@example.test"));
    await choose("Reset password");
    await screen.findByRole("alertdialog");
    await anotherAdminChanges({ email: "maria.new@example.test" });
    await waitFor(() =>
      expect(screen.getByRole("alertdialog")).toHaveTextContent("(maria.new@example.test)"),
    );
  });

  it("closes without acting when the person was deactivated meanwhile", async () => {
    openTableOf(user("u2", "maria@example.test"));
    await askToDeactivate();
    await anotherAdminChanges({ is_active: false });
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(toast.info).toHaveBeenCalledExactlyOnceWith("User was already deactivated");
    expect(mockRpc).not.toHaveBeenCalledWith("reactivate_user", expect.anything());

    await anotherAdminChanges({ is_active: true });
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("closes without acting when the change took the person out of the filtered list", async () => {
    openTableOf(user("u2", "maria@example.test"));
    await askToDeactivate();
    leftTheList = true;
    await anotherAdminChanges({ is_active: false });
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(toast.info).toHaveBeenCalledExactlyOnceWith("User was already deactivated");
  });

  it("opens again with the person of the row, not with the one of the last time", async () => {
    openTableOf(user("u2", "maria@example.test"));
    await askToDeactivate();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    await anotherAdminChanges({ is_active: false, updated_at: "2030-01-01T00:00:00+00:00" });
    await askTo("Reactivate");
    expect(toast.info).not.toHaveBeenCalled();
  });

  it("still says it is done when the table hears of its own change first", async () => {
    let answer!: (value: Answer) => void;
    deactivate = () => new Promise((resolve) => (answer = resolve));
    openTableOf(user("u2", "maria@example.test"));
    await askToDeactivate();
    confirm();
    await anotherAdminChanges({ is_active: false });
    await act(async () => answer({ data: { status: "ok", user_id: "u2" }, error: null }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("User deactivated"));
    expect(toast.info).not.toHaveBeenCalled();
  });
});

it("reactivates the chosen person, and says so", async () => {
  reactivate.mockResolvedValue({ data: { status: "ok", user_id: "u2" }, error: null });
  openTableOf({ ...user("u2", "maria@example.test"), is_active: false });
  await askTo("Reactivate");
  fireEvent.click(screen.getByRole("button", { name: "Reactivate" }));
  await waitFor(() => expect(toast.success).toHaveBeenCalledWith("User reactivated"));
  expect(reactivate).toHaveBeenCalledExactlyOnceWith({ p_user_id: "u2" });
});
