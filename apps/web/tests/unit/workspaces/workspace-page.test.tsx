import type { ComponentProps } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import type { WorkspaceRole } from "@repo/types/auth";

const { rpc, invoke, replace } = vi.hoisted(() => ({
  rpc: vi.fn(),
  invoke: vi.fn(),
  replace: vi.fn(),
}));

vi.mock("@repo/db", () => ({
  createClient: () => ({
    rpc,
    functions: { invoke },
    auth: {
      getClaims: () => Promise.resolve({ data: { claims: { sub: "viewer" } } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: vi.fn() } } }),
    },
  }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/components/ui/sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { workspaceKeys } from "@repo/hooks";
import { toast } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { WorkspacePage } from "@/components/workspaces/workspace-page";

const ACME = "0b9f4f0e-7f0e-4c39-9a53-1f0a8c1f6a10";
const ACME_PUBLIC_ID = "ws_7YWHMfk9JZe1LMQ5";
const STARTED_AT = "2026-01-01T00:00:00Z";
const VIEWER = "viewer@example.test";

const person = (id: string, workspace_role: WorkspaceRole) => ({
  id,
  email: `${id}@example.test`,
  first_name: null,
  last_name: null,
  avatar_url: null,
  workspace_role,
  is_active: true,
});
const page = (rows: unknown[]) => ({
  data: rows,
  total: rows.length,
  page: 1,
  page_size: 10,
  total_pages: 1,
});
const invitation = (email: string, workspace_role: WorkspaceRole, is_usable = true) => ({
  id: `id-${email}`,
  email,
  workspace_role,
  created_at: "2026-12-25T12:00:00+00:00",
  expires_at: "2099-01-01T12:00:00+00:00",
  is_usable,
});

let queryClient: QueryClient;

type Answers = Record<string, unknown>;

const refused = (code: string) => ({ data: null, error: { code, message: "raw sql text" } });

function openPageAs(
  role: WorkspaceRole,
  answers: Answers = {},
  address: Omit<ComponentProps<typeof NuqsTestingAdapter>, "children"> = {},
) {
  const replies: Answers = {
    get_my_workspaces: [
      {
        id: ACME,
        public_id: ACME_PUBLIC_ID,
        name: "Acme",
        workspace_role: role,
        updated_at: STARTED_AT,
      },
    ],
    get_workspace_members: page([
      person("viewer", role),
      person("other-owner", "owner"),
      person("other-admin", "admin"),
      person("other-member", "member"),
    ]),
    get_workspace_invitations: [
      invitation("late@example.test", "admin", false),
      invitation("future-owner@example.test", "owner"),
    ],
  };
  rpc.mockImplementation((name: string) =>
    Promise.resolve(answers[name] ?? { data: replies[name] ?? null, error: null }),
  );
  render(
    <NuqsTestingAdapter hasMemory {...address}>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <WorkspacePage publicId={ACME_PUBLIC_ID} viewerId="viewer" />
        </TooltipProvider>
      </QueryClientProvider>
    </NuqsTestingAdapter>,
  );
  return screen.findByText("other-member@example.test");
}

async function openMenuOf(email: string) {
  fireEvent.keyDown(screen.getByRole("button", { name: `Actions for ${email}` }), { key: "Enter" });
  return (await screen.findAllByRole("menuitem")).map(({ textContent }) => textContent);
}

const peopleWithMenu = () =>
  screen
    .queryAllByRole("button", { name: /^Actions for / })
    .map((button) => button.getAttribute("aria-label")?.replace("Actions for ", ""));

const openPendingInvitations = () =>
  fireEvent.mouseDown(screen.getByRole("tab", { name: /^Pending invitations/ }));

const chooseInMenu = (name: string) => fireEvent.click(screen.getByRole("menuitem", { name }));

const calls = (name: string) => rpc.mock.calls.filter(([called]) => called === name);

beforeEach(() => {
  vi.clearAllMocks();
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  invoke.mockResolvedValue({ data: { data: { sent: true }, error: null }, error: null });
});

afterEach(() => vi.useRealTimers());

describe("what each role sees of a workspace", () => {
  it("gives a member the people and the way out, and nothing to manage", async () => {
    await openPageAs("member");
    expect(peopleWithMenu()).toEqual([]);
    expect(screen.queryByLabelText("Name")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Invite a person" })).not.toBeInTheDocument();
    expect(calls("get_workspace_invitations")).toEqual([]);
    expect(screen.getByRole("button", { name: "Leave workspace" })).toBeVisible();
  });

  it("keeps an admin away from owners, from invited owners and from their own role", async () => {
    await openPageAs("admin");
    expect(peopleWithMenu()).toEqual(["other-admin@example.test", "other-member@example.test"]);
    openPendingInvitations();
    await screen.findByText("late@example.test");
    expect(peopleWithMenu()).toEqual(["late@example.test"]);
  });

  it.each([
    ["admin", "Only an owner can send it again."],
    ["owner", "Send it again."],
  ] as const)("tells an %s who can renew an unusable owner invitation", async (role, who) => {
    await openPageAs(role, {
      get_workspace_invitations: {
        data: [invitation("late-owner@example.test", "owner", false)],
        error: null,
      },
    });
    openPendingInvitations();
    expect(await screen.findByRole("cell", { name: `No longer works. ${who}` })).toBeVisible();
    expect(peopleWithMenu().includes("late-owner@example.test")).toBe(role === "owner");
  });

  it("stops saying that an invitation works when its time passes", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const inTwoMinutes = new Date(Date.now() + 120_000).toISOString();
    await openPageAs("admin", {
      get_workspace_invitations: {
        data: [
          { ...invitation("guest@example.test", "member"), expires_at: inTwoMinutes },
          { ...invitation("future-owner@example.test", "owner"), expires_at: inTwoMinutes },
        ],
        error: null,
      },
    });
    openPendingInvitations();
    const working = () => screen.queryAllByRole("cell", { name: /@example.test.*Expires/ });
    await waitFor(() => expect(working()).toHaveLength(2));
    await act(() => vi.advanceTimersByTimeAsync(180_000));
    expect(working()).toEqual([]);
    expect(screen.getByRole("cell", { name: "No longer works. Send it again." })).toBeVisible();
    expect(
      screen.getByRole("cell", { name: "No longer works. Only an owner can send it again." }),
    ).toBeVisible();
  });

  it("lets an owner manage everyone, and change their own role but not remove themselves", async () => {
    await openPageAs("owner");
    expect(peopleWithMenu()).toHaveLength(4);
    expect(await openMenuOf(VIEWER)).toEqual(["Change role"]);
  });

  it("counts the pending invitations on their tab, and says when there are none", async () => {
    await openPageAs("owner");
    expect(await screen.findByRole("tab", { name: "Pending invitations 2" })).toBeVisible();
    rpc.mockResolvedValue({ data: [], error: null });
    await act(() => queryClient.invalidateQueries({ queryKey: workspaceKeys.invitations(ACME) }));
    openPendingInvitations();
    expect(await screen.findByText("No pending invitations")).toBeVisible();
    expect(screen.getByRole("tab", { name: "Pending invitations" })).toBeVisible();
  });

  it("opens the pending invitations from a shared link", async () => {
    await openPageAs("owner", {}, { searchParams: "?people=pending" });
    expect(await screen.findByText("late@example.test")).toBeVisible();
    expect(screen.getByText("other-member@example.test")).not.toBeVisible();
  });

  it("keeps the member search and the address while the pending invitations are open", async () => {
    const onUrlUpdate = vi.fn();
    const address = () => onUrlUpdate.mock.lastCall?.[0].queryString;
    await openPageAs("owner", {}, { onUrlUpdate });
    const search = screen.getByRole("textbox", { name: /Search/ });
    fireEvent.change(search, { target: { value: "maria" } });
    openPendingInvitations();
    await screen.findByText("late@example.test");
    expect(search).not.toBeVisible();
    await waitFor(() => expect(address()).toBe("?people=pending"));
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Members" }));
    expect(screen.getByRole("textbox", { name: /Search/ })).toHaveValue("maria");
    await waitFor(() => expect(address()).toBe(""));
  });

  it.each([
    ["admin", ["Admin", "Member"]],
    ["owner", ["Owner", "Admin", "Member"]],
  ] as const)("offers an %s only the roles they may give", async (role, offered) => {
    await openPageAs(role);
    await openMenuOf("other-member@example.test");
    chooseInMenu("Change role");
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getAllByRole("radio")).toHaveLength(offered.length);
    for (const name of offered) expect(within(dialog).getByLabelText(name)).toBeVisible();
    expect(within(dialog).getByRole("button", { name: "Save role" })).toBeDisabled();
  });
});

it("searches people from the first page, and keeps the text out of the address bar", async () => {
  const onUrlUpdate = vi.fn();
  const middlePage = {
    data: { ...page([person("other-member", "member")]), total_pages: 5 },
    error: null,
  };
  await openPageAs(
    "member",
    { get_workspace_members: middlePage },
    { searchParams: "?page=3", onUrlUpdate },
  );
  expect(calls("get_workspace_members").at(-1)?.[1]).toMatchObject({ p_page: 3 });
  fireEvent.change(screen.getByRole("textbox", { name: /Search/ }), {
    target: { value: "maria@example.test" },
  });
  await waitFor(() =>
    expect(calls("get_workspace_members").at(-1)?.[1]).toMatchObject({
      p_search: "maria@example.test",
      p_page: 1,
    }),
  );
  await waitFor(() => expect(onUrlUpdate).toHaveBeenCalled());
  expect(onUrlUpdate.mock.lastCall?.[0].queryString).toBe("");
});

it("announces that a search found nobody, and offers a way out of it", async () => {
  const answers: Answers = {};
  await openPageAs("member", answers);
  answers.get_workspace_members = { data: page([]), error: null };
  fireEvent.change(screen.getByRole("textbox", { name: /Search/ }), {
    target: { value: "nobody" },
  });
  expect(
    await screen.findByText(/^No matching members/, { selector: "[role=status]" }),
  ).toBeInTheDocument();

  delete answers.get_workspace_members;
  fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
  expect(await screen.findByText("other-member@example.test")).toBeInTheDocument();
  expect(screen.getByRole("textbox", { name: /Search/ })).toHaveValue("");
});

describe("managing the people of a workspace", () => {
  const renamed = (name: string) => ({
    data: { id: ACME, name, updated_at: "2026-02-02T00:00:00Z" },
    error: null,
  });

  const readAgain = () => act(() => queryClient.invalidateQueries({ queryKey: workspaceKeys.all }));

  it("changes a role and reads the people again", async () => {
    await openPageAs("owner");
    await openMenuOf("other-member@example.test");
    chooseInMenu("Change role");
    fireEvent.click(await screen.findByLabelText("Admin"));
    fireEvent.click(screen.getByRole("button", { name: "Save role" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(calls("update_member_role")).toEqual([
      [
        "update_member_role",
        {
          p_workspace_id: ACME,
          p_user_id: "other-member",
          p_new_role: "admin",
          p_expected_role: "member",
        },
      ],
    ]);
    await waitFor(() => expect(calls("get_workspace_members")).toHaveLength(2));
  });

  it("refuses to change a role that someone else changed meanwhile, and loads the current one", async () => {
    const answers: Answers = { update_member_role: refused("40001") };
    await openPageAs("owner", answers);
    await openMenuOf("other-member@example.test");
    chooseInMenu("Change role");
    fireEvent.click(await screen.findByLabelText("Owner"));
    answers.get_workspace_members = {
      data: page([person("viewer", "owner"), person("other-member", "admin")]),
      error: null,
    };
    await readAgain();
    fireEvent.click(screen.getByRole("button", { name: "Save role" }));

    const conflict = await screen.findByRole("alertdialog");
    expect(conflict).toHaveTextContent(
      "Someone else changed the role of other-member@example.test",
    );
    expect(calls("update_member_role")[0]?.[1]).toMatchObject({ p_expected_role: "member" });
    expect(screen.queryByRole("dialog", { hidden: true })).not.toBeInTheDocument();
    fireEvent.click(within(conflict).getByRole("button", { name: "Load latest" }));
    await waitFor(() => expect(screen.getByLabelText("Admin")).toBeChecked());
    expect(screen.getByRole("button", { name: "Save role" })).toBeDisabled();
  });

  it("removes a person only after a confirmation that names them", async () => {
    await openPageAs("admin");
    await openMenuOf("other-member@example.test");
    chooseInMenu("Remove from workspace");
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent("Remove other-member@example.test from Acme?");
    expect(calls("remove_workspace_member")).toEqual([]);
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(calls("remove_workspace_member")).toEqual([
      ["remove_workspace_member", { p_workspace_id: ACME, p_user_id: "other-member" }],
    ]);
  });

  it("closes the removal when the person leaves the list first, and asks nothing if they return", async () => {
    let finish = (_answer: unknown) => {};
    const answers: Answers = {
      remove_workspace_member: new Promise((resolve) => (finish = resolve)),
    };
    await openPageAs("admin", answers);
    await openMenuOf("other-member@example.test");
    chooseInMenu("Remove from workspace");
    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));

    const withThem = page([person("viewer", "admin"), person("other-member", "member")]);
    answers.get_workspace_members = { data: page([person("viewer", "admin")]), error: null };
    await readAgain();
    await act(async () => finish({ data: null, error: null }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());

    answers.get_workspace_members = { data: withThem, error: null };
    await readAgain();
    expect(await screen.findByText("other-member@example.test")).toBeVisible();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("says why it refused when the person changed meanwhile", async () => {
    const answers: Answers = { remove_workspace_member: refused("42501") };
    await openPageAs("admin", answers);
    await openMenuOf("other-member@example.test");
    chooseInMenu("Remove from workspace");
    answers.get_workspace_members = {
      data: page([person("viewer", "admin"), person("other-member", "owner")]),
      error: null,
    };
    fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
    await waitFor(() =>
      expect(screen.queryByText("other-owner@example.test")).not.toBeInTheDocument(),
    );
    await act(() => new Promise((resolve) => setTimeout(resolve)));
    expect(await screen.findByRole("alert")).toHaveTextContent("You don't have permission");
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("does not offer to undo a role that someone else gave meanwhile", async () => {
    const answers: Answers = {};
    await openPageAs("admin", answers);
    await openMenuOf("other-member@example.test");
    chooseInMenu("Change role");
    await screen.findByRole("dialog");
    answers.get_workspace_members = {
      data: page([person("viewer", "admin"), person("other-member", "admin")]),
      error: null,
    };
    await readAgain();
    expect(screen.getByRole("button", { name: "Save role" })).toBeDisabled();
  });

  it("opens the role of a person from their row, only where the viewer may change it", async () => {
    await openPageAs("admin");
    expect(
      screen.queryByRole("button", { name: "other-owner@example.test" }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "other-member@example.test" }));
    expect(await screen.findByRole("dialog")).toHaveTextContent("Change role");
  });

  it("shows a member the names of the others, and searches only by name", async () => {
    const ada = { ...person("owner", "owner"), first_name: "Ada", last_name: "Lovelace" };
    await openPageAs("member", {
      get_workspace_members: {
        data: page([{ ...ada, email: null }, person("other-member", "member")]),
        error: null,
      },
    });
    expect(await screen.findByText("Ada Lovelace")).toBeVisible();
    expect(screen.getByLabelText("Search members")).toHaveAttribute("placeholder", "Name...");
  });

  it("finds a pending invitation by its email", async () => {
    await openPageAs("owner");
    openPendingInvitations();
    await screen.findByText("late@example.test");
    const box = screen.getByLabelText("Search invitations");
    fireEvent.change(box, { target: { value: " FUTURE" } });
    await waitFor(() => expect(screen.queryByText("late@example.test")).not.toBeInTheDocument());
    expect(screen.getByText("future-owner@example.test")).toBeVisible();
    fireEvent.change(box, { target: { value: "nobody" } });
    expect(
      await screen.findByText(/^No matching invitations/, { selector: "[role=status]" }),
    ).toBeInTheDocument();
  });

  it("keeps the focus on the name while it saves", async () => {
    await openPageAs("admin", { update_workspace_name: new Promise(() => {}) });
    const name = screen.getByLabelText("Name");
    name.focus();
    fireEvent.change(name, { target: { value: "Acme Labs" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("button", { name: "Saving..." });
    expect(name).toBeEnabled();
    expect(name).toHaveAttribute("readonly");
  });

  it("closes the invitation form of a person who stops managing, and does not bring it back", async () => {
    const answers: Answers = {};
    const setRole = async (workspace_role: WorkspaceRole) => {
      answers.get_my_workspaces = {
        data: [
          {
            id: ACME,
            public_id: ACME_PUBLIC_ID,
            name: "Acme",
            workspace_role,
            updated_at: STARTED_AT,
          },
        ],
        error: null,
      };
      await readAgain();
    };
    await openPageAs("admin", answers);
    fireEvent.click(screen.getByRole("button", { name: "Invite a person" }));
    await screen.findByRole("dialog");
    await setRole("member");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await setRole("admin");
    expect(await screen.findByRole("button", { name: "Invite a person" })).toBeVisible();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("renames the workspace with the spaces trimmed, and refuses a short name on the field", async () => {
    await openPageAs("admin", { update_workspace_name: renamed("Acme Labs") });
    const name = screen.getByLabelText("Name");
    const save = screen.getByRole("button", { name: "Save" });
    expect(save).toBeDisabled();
    fireEvent.change(name, { target: { value: " A " } });
    fireEvent.click(save);
    expect(await screen.findByText("Name must be at least 2 characters")).toBeVisible();
    expect(name).toHaveFocus();
    expect(calls("update_workspace_name")).toEqual([]);

    fireEvent.change(name, { target: { value: " Acme Labs " } });
    fireEvent.click(save);
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Workspace renamed"));
    expect(calls("update_workspace_name")).toEqual([
      [
        "update_workspace_name",
        { p_workspace_id: ACME, p_name: "Acme Labs", p_expected_updated_at: STARTED_AT },
      ],
    ]);
  });

  it("stops refusing the name once the saved one is typed again", async () => {
    await openPageAs("admin");
    const name = screen.getByLabelText("Name");
    fireEvent.change(name, { target: { value: " " } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(name).toHaveAttribute("aria-invalid", "true");
    fireEvent.change(name, { target: { value: "Acme" } });
    expect(name).not.toHaveAttribute("aria-invalid", "true");
  });

  it("says inside the form why a name was not saved, until a later save works", async () => {
    const answers: Answers = { update_workspace_name: refused("42501") };
    await openPageAs("admin", answers);
    const name = screen.getByLabelText<HTMLInputElement>("Name");
    fireEvent.change(name, { target: { value: "Acme Labs" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("You don't have permission");
    expect(name.form).toContainElement(alert);
    expect(name).toHaveValue("Acme Labs");

    answers.update_workspace_name = renamed("Acme Labs");
    fireEvent.click(await screen.findByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
  });

  it("writes nothing when only spaces were added around the saved name", async () => {
    await openPageAs("admin");
    const name = screen.getByLabelText("Name");
    fireEvent.change(name, { target: { value: " Acme " } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(name).toHaveValue("Acme"));
    expect(calls("update_workspace_name")).toEqual([]);
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("says that the workspace was renamed once the new name was read back", async () => {
    const answers: Answers = { update_workspace_name: renamed("Acme Labs") };
    await openPageAs("admin", answers);
    const name = screen.getByLabelText("Name");
    const cached = () =>
      JSON.stringify(queryClient.getQueriesData({ queryKey: workspaceKeys.all }));
    const whenAnnounced = new Promise<string>((resolve) => {
      vi.mocked(toast.success).mockImplementationOnce(() => {
        resolve(cached());
        return "";
      });
    });
    const readBack = {
      id: ACME,
      public_id: ACME_PUBLIC_ID,
      name: "Acme Labs",
      workspace_role: "admin",
    };
    answers.get_my_workspaces = {
      data: [{ ...readBack, updated_at: "2026-02-02T00:00:00Z" }],
      error: null,
    };
    fireEvent.change(name, { target: { value: "Acme Labs" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await whenAnnounced).toContain("Acme Labs");
    await waitFor(() => expect(name).toHaveValue("Acme Labs"));
  });

  it("refuses to overwrite a newer name, and loads it when the person asks", async () => {
    const answers: Answers = { update_workspace_name: refused("40001") };
    await openPageAs("admin", answers);
    const name = screen.getByLabelText("Name");
    fireEvent.change(name, { target: { value: "Acme Labs" } });
    const newer = {
      id: ACME,
      public_id: ACME_PUBLIC_ID,
      name: "Acme Group",
      workspace_role: "admin",
    };
    answers.get_my_workspaces = {
      data: [{ ...newer, updated_at: "2026-02-02T00:00:00Z" }],
      error: null,
    };
    await act(() => queryClient.invalidateQueries({ queryKey: workspaceKeys.all }));
    expect(await screen.findByText("Name and people of Acme Group.")).toBeVisible();
    expect(name).toHaveValue("Acme Labs");

    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent("Someone else renamed the workspace");
    expect(calls("update_workspace_name")[0]?.[1]).toMatchObject({
      p_expected_updated_at: STARTED_AT,
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Load latest" }));
    await waitFor(() => expect(name).toHaveValue("Acme Group"));
  });

  it("keeps the saved name and its version when the workspace cannot be read again", async () => {
    const answers: Answers = { update_workspace_name: renamed("Acme Labs") };
    await openPageAs("admin", answers);
    const name = screen.getByLabelText("Name");
    answers.get_my_workspaces = refused("PGRST000");
    fireEvent.change(name, { target: { value: "Acme Labs" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Workspace renamed"));
    expect(name).toHaveValue("Acme Labs");

    fireEvent.change(name, { target: { value: "Acme Group" } });
    fireEvent.click(await screen.findByRole("button", { name: "Save" }));
    await waitFor(() => expect(calls("update_workspace_name")).toHaveLength(2));
    expect(calls("update_workspace_name")[1]?.[1]).toMatchObject({
      p_expected_updated_at: "2026-02-02T00:00:00Z",
    });
  });

  it("keeps a new name and offers no latest one when that one cannot be read", async () => {
    const answers: Answers = { update_workspace_name: refused("40001") };
    await openPageAs("admin", answers);
    const name = screen.getByLabelText("Name");
    answers.get_my_workspaces = refused("42501");
    fireEvent.change(name, { target: { value: "Acme Labs" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("You don't have permission");
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(name).toHaveValue("Acme Labs");
  });

  it("keeps a chosen role and offers no latest one when the people cannot be read", async () => {
    const answers: Answers = { update_member_role: refused("40001") };
    await openPageAs("owner", answers);
    await openMenuOf("other-member@example.test");
    chooseInMenu("Change role");
    fireEvent.click(await screen.findByLabelText("Admin"));
    answers.get_workspace_members = refused("42501");
    fireEvent.click(screen.getByRole("button", { name: "Save role" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("You don't have permission");
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Admin")).toBeChecked();
  });

  it("keeps the people and an open dialog when a refresh fails", async () => {
    const answers: Answers = {};
    await openPageAs("admin", answers);
    await screen.findByRole("tab", { name: "Pending invitations 2" });
    await openMenuOf("other-member@example.test");
    chooseInMenu("Change role");
    await screen.findByRole("dialog");
    answers.get_workspace_members = refused("PGRST000");
    answers.get_workspace_invitations = refused("PGRST000");
    await readAgain();
    expect(await screen.findByText(/^Could not refresh the members/)).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("other-admin@example.test")).toBeInTheDocument();
  });

  it("keeps the pending invitations and an open question when a refresh fails", async () => {
    const answers: Answers = {};
    await openPageAs("admin", answers);
    openPendingInvitations();
    await screen.findByText("late@example.test");
    await openMenuOf("late@example.test");
    chooseInMenu("Withdraw invitation");
    await screen.findByRole("alertdialog");
    answers.get_workspace_invitations = refused("PGRST000");
    await readAgain();
    expect(await screen.findByText(/^Could not refresh the invitations/)).toBeVisible();
    expect(screen.getByRole("alertdialog")).toHaveTextContent("late@example.test");
    expect(screen.getByText("late@example.test", { selector: "td *" })).toBeVisible();
  });

  it("stops asking to withdraw an invitation that someone else withdrew", async () => {
    const answers: Answers = {};
    await openPageAs("admin", answers);
    openPendingInvitations();
    await screen.findByText("late@example.test");
    await openMenuOf("late@example.test");
    chooseInMenu("Withdraw invitation");
    await screen.findByRole("alertdialog");
    answers.get_workspace_invitations = { data: [], error: null };
    await readAgain();
    expect(await screen.findByText("No pending invitations")).toBeVisible();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("says when the people cannot be read, and tries again", async () => {
    rpc.mockReset();
    void openPageAs("member", { get_workspace_members: refused("PGRST000") }).catch(() => null);
    expect(await screen.findByText("Could not load the members")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(calls("get_workspace_members")).toHaveLength(2));
  });
});

describe("leaving a workspace", () => {
  const leave = async () => {
    fireEvent.click(screen.getByRole("button", { name: "Leave workspace" }));
    fireEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Leave" }),
    );
  };

  it("goes to the portal once the person is out", async () => {
    await openPageAs("member");
    await leave();
    await waitFor(() => expect(replace).toHaveBeenCalledExactlyOnceWith("/portal"));
    expect(calls("remove_workspace_member")).toEqual([
      ["remove_workspace_member", { p_workspace_id: ACME, p_user_id: "viewer" }],
    ]);
  });

  it("keeps the only owner in, and says what to do first", async () => {
    await openPageAs("owner", { remove_workspace_member: refused("WSP01") });
    await leave();
    expect(await screen.findByRole("alert")).toHaveTextContent(/owner/i);
    expect(replace).not.toHaveBeenCalled();
  });
});

describe("inviting to a workspace", () => {
  const refusal = (code: string) => ({
    data: null,
    error: Object.assign(new Error("non-2xx"), {
      context: new Response(JSON.stringify({ data: null, error: { code, message: "raw" } }), {
        status: 409,
      }),
    }),
  });

  const invite = async (email: string) => {
    fireEvent.click(screen.getByRole("button", { name: "Invite a person" }));
    const field = await screen.findByLabelText("Email");
    fireEvent.change(field, { target: { value: email } });
    fireEvent.click(screen.getByRole("button", { name: "Send invitation" }));
    return field;
  };

  it("shows a title over the roles and names their group with it", async () => {
    await openPageAs("admin");
    fireEvent.click(screen.getByRole("button", { name: "Invite a person" }));
    const title = within(await screen.findByRole("dialog")).getByText("Role");
    expect(title).toBeVisible();
    expect(screen.getByRole("radiogroup", { name: "Role" })).toHaveAttribute(
      "aria-labelledby",
      title.id,
    );
  });

  it("sends the address and the role, and closes", async () => {
    await openPageAs("admin");
    await invite("new@example.test");
    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith("Invitation sent to new@example.test"),
    );
    expect(invoke).toHaveBeenCalledExactlyOnceWith("send-workspace-invitation", {
      body: { workspace_id: ACME_PUBLIC_ID, email: "new@example.test", workspace_role: "member" },
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("does not let the address change while its invitation is sent", async () => {
    invoke.mockReturnValue(new Promise(() => {}));
    await openPageAs("admin");
    const field = await invite("new@example.test");
    expect(await screen.findByRole("button", { name: "Sending..." })).toHaveAttribute(
      "aria-busy",
      "true",
    );
    expect(field).toHaveAttribute("readonly");
  });

  it.each([
    ["INV03", true],
    ["INV05", true],
    ["INV04", false],
  ])("keeps the dialog open on %s, with the field marked: %s", async (code, isMarked) => {
    invoke.mockResolvedValue(refusal(code));
    await openPageAs("admin");
    const field = await invite("new@example.test");
    const alert = await screen.findByRole("alert");
    expect(alert).not.toHaveTextContent("raw");
    expect(field).toHaveAttribute("aria-invalid", String(isMarked));
    expect(field).toHaveValue("new@example.test");
  });

  it("says which link no longer works, and sends it again with the same role", async () => {
    await openPageAs("admin");
    openPendingInvitations();
    expect(
      await screen.findByRole("cell", { name: "No longer works. Send it again." }),
    ).toBeVisible();
    await openMenuOf("late@example.test");
    chooseInMenu("Send again");
    await waitFor(() => expect(invoke).toHaveBeenCalledOnce());
    expect(invoke.mock.calls[0]?.[1]).toEqual({
      body: { workspace_id: ACME_PUBLIC_ID, email: "late@example.test", workspace_role: "admin" },
    });
  });

  it("opens the page of the address, and writes there the page that it moves to", async () => {
    const onUrlUpdate = vi.fn();
    const many = Array.from({ length: 11 }, (_, index) =>
      invitation(`guest-${index}@example.test`, "member"),
    );
    await openPageAs(
      "admin",
      { get_workspace_invitations: { data: many, error: null } },
      { searchParams: "?pending-page=2", onUrlUpdate },
    );
    openPendingInvitations();
    expect(await screen.findByText("guest-10@example.test")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Go to previous page" }));
    expect(await screen.findByText("guest-0@example.test")).toBeVisible();
    expect(onUrlUpdate.mock.lastCall?.[0].queryString).not.toContain("pending-page=");
  });

  it.each([
    ["the tab", () => fireEvent.mouseDown(screen.getByRole("tab", { name: "Members" }))],
    ["the page", () => fireEvent.click(screen.getByRole("button", { name: "Go to next page" }))],
  ])("says that it could not send again, even after leaving %s", async (_place, leave) => {
    let refuse = () => {};
    invoke.mockReturnValue(
      new Promise((resolve) => {
        refuse = () => resolve(refusal("rate_limited"));
      }),
    );
    const others = Array.from({ length: 10 }, (_, index) =>
      invitation(`other-${index}@example.test`, "member"),
    );
    await openPageAs("admin", {
      get_workspace_invitations: {
        data: [invitation("late@example.test", "admin", false), ...others],
        error: null,
      },
    });
    openPendingInvitations();
    await screen.findByText("late@example.test");
    await openMenuOf("late@example.test");
    chooseInMenu("Send again");
    await waitFor(() => expect(invoke).toHaveBeenCalledOnce());
    leave();
    refuse();
    await waitFor(() => expect(toast.error).toHaveBeenCalledOnce());
  });

  it("withdraws an invitation after a confirmation", async () => {
    await openPageAs("admin");
    openPendingInvitations();
    await screen.findByText("late@example.test");
    await openMenuOf("late@example.test");
    chooseInMenu("Withdraw invitation");
    fireEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Withdraw" }),
    );
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(calls("revoke_workspace_invitation")).toEqual([
      [
        "revoke_workspace_invitation",
        { p_workspace_id: ACME, p_invitation_id: "id-late@example.test" },
      ],
    ]);
  });

  it("does not show the failed withdrawal of one invitation on the next", async () => {
    await openPageAs("owner", { revoke_workspace_invitation: refused("INV01") });
    openPendingInvitations();
    await screen.findByText("late@example.test");
    await openMenuOf("late@example.test");
    chooseInMenu("Withdraw invitation");
    const first = within(await screen.findByRole("alertdialog"));
    fireEvent.click(first.getByRole("button", { name: "Withdraw" }));
    expect(await first.findByRole("alert")).toHaveTextContent("no longer works");
    fireEvent.click(first.getByRole("button", { name: "Cancel" }));

    await openMenuOf("future-owner@example.test");
    chooseInMenu("Withdraw invitation");
    const next = await screen.findByRole("alertdialog");
    expect(next).toHaveTextContent("future-owner@example.test");
    expect(within(next).queryByRole("alert")).toBeNull();
  });
});
