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
    rpc: mockRpc,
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
vi.mock("@/components/ui/sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { toast } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AdminUsersTable } from "@/components/admin/admin-users-table";

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const user = (id: string, email: string) => ({
  id,
  email,
  first_name: "Maria",
  last_name: "Garcia",
  avatar_url: null,
  app_role: id === ADMIN ? "admin" : "standard",
  org_role: "member",
  is_active: true,
  created_at: "2025-02-01T00:00:00Z",
  updated_at: "2025-02-01T00:00:00Z",
  deactivated_at: null,
  last_sign_in_at: null,
  last_active_at: null,
});

type Answer = { data: unknown; error: unknown };
let deactivate: () => Promise<Answer>;

function openTableOf(row: ReturnType<typeof user>) {
  mockRpc.mockImplementation((name: string) =>
    name === "deactivate_user"
      ? deactivate()
      : Promise.resolve({
          data: { data: [row], total: 1, page: 1, page_size: 10, total_pages: 1 },
          error: null,
        }),
  );
  render(
    <NuqsTestingAdapter>
      <QueryClientProvider client={new QueryClient()}>
        <TooltipProvider>
          <AdminUsersTable currentUserId={ADMIN} />
        </TooltipProvider>
      </QueryClientProvider>
    </NuqsTestingAdapter>,
  );
}

async function askToDeactivate() {
  const [menu] = await screen.findAllByRole("button", { name: "Row actions" });
  if (!menu) throw new Error("the table has no row actions");
  fireEvent.keyDown(menu, { key: "Enter" });
  fireEvent.click(await screen.findByRole("menuitem", { name: "Deactivate" }));
  fireEvent.click(await screen.findByRole("button", { name: "Deactivate" }));
}

const refuse = (code: string) => () =>
  Promise.resolve({ data: null, error: { code, message: "raw sql text" } });

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("ResizeObserver", ResizeObserverStub);
});

describe("deactivating a user from the table", () => {
  it.each([
    ["the admin's own account", ADMIN, "42501", "You can't deactivate your own account."],
    ["a user the admin may not touch", "u2", "42501", "You don't have permission"],
    ["a server that is down", "u2", "PGRST000", "This service is unavailable"],
  ])("shows the reason inside the dialog for %s", async (_what, id, code, reason) => {
    deactivate = refuse(code);
    openTableOf(user(id, "maria@example.com"));
    await askToDeactivate();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(reason);
    expect(alert).not.toHaveTextContent("raw");
    expect(screen.getByRole("button", { name: "Deactivate" })).toBeEnabled();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("stays open while it works, and closes when it is done", async () => {
    let answer!: (value: Answer) => void;
    deactivate = () => new Promise((resolve) => (answer = resolve));
    openTableOf(user("u2", "maria@example.com"));
    await askToDeactivate();

    expect(await screen.findByRole("button", { name: "Processing..." })).toBeDisabled();
    await act(async () => answer({ data: { status: "ok", user_id: "u2" }, error: null }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("User deactivated"));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });
});
