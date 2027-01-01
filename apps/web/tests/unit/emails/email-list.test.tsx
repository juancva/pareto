import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";

const { rpc, saveSetting } = vi.hoisted(() => ({ rpc: vi.fn(), saveSetting: vi.fn() }));
vi.mock("@repo/db", async (original) => ({ ...(await original()), createClient: () => ({ rpc }) }));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_SITE_URL: "https://app.example.com" } }));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/lib/settings/server-actions", () => ({ updateAppSettingAction: saveSetting }));
vi.mock("@/components/ui/sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { ERROR_TEXT } from "@repo/db/errors";
import { EmailList } from "@/components/admin/emails/email-list";
import { toast } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { actionFail, actionOk } from "@/lib/actions/types";
import { brand } from "@/lib/brand";
import {
  EMAIL_CATALOG,
  type EmailTemplate,
} from "../../../../../supabase/functions/_shared/emails/catalog";

const CATALOG: EmailTemplate[] = Object.values(EMAIL_CATALOG);
const CATALOG_NAMES = CATALOG.map(({ name }) => name);

const savedEmail = (changes: object = {}) => ({
  template_key: "reset_password",
  version: 1,
  name: "Forgotten key",
  subject: "Choose a new password",
  body: { type: "doc", content: [{ type: "emailButton" }] },
  button_label: "Choose",
  button_url: null,
  published_at: "2026-12-30T10:00:00Z",
  published_by_name: "Ada Admin",
  ...changes,
});
const settingOf = (value: boolean) => ({
  key: "email_welcome_enabled",
  value,
  description: null,
  updated_at: `welcome-is-${value}`,
});

let emails: { data: unknown; error: unknown };
let settings: { data: unknown; error: unknown };
let queryClient: QueryClient;

Element.prototype.scrollIntoView = vi.fn();
Element.prototype.hasPointerCapture = () => false;

beforeEach(() => {
  vi.clearAllMocks();
  emails = { data: [], error: null };
  settings = { data: [settingOf(true)], error: null };
  rpc.mockImplementation(async (name: string) => (name === "get_app_settings" ? settings : emails));
  saveSetting.mockImplementation(async ({ key, value }) => {
    settings = { data: [settingOf(value)], error: null };
    return actionOk({ key, value, description: null, updatedAt: `welcome-is-${value}` });
  });
});

afterEach(() => vi.useRealTimers());

const EVERY_EMAIL = "?page-size=20";

function openList(searchParams = EVERY_EMAIL) {
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <NuqsTestingAdapter searchParams={searchParams} hasMemory>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <EmailList />
        </TooltipProvider>
      </QueryClientProvider>
    </NuqsTestingAdapter>,
  );
}

const rowOf = async (name: string) => {
  const link = await screen.findByRole("link", { name });
  return within(link.closest("tr")!);
};
const listedNames = () => screen.queryAllByRole("link").map((link) => link.textContent);
function searchFor(value: string) {
  fireEvent.change(screen.getByRole("textbox", { name: "Search emails" }), { target: { value } });
  act(() => vi.advanceTimersByTime(300));
}
const REQUIRED = "Email required";
const welcomeSwitch = () => screen.findByRole("switch", { name: "Send Welcome" });

describe("the list of emails", () => {
  it("shows every email of the catalog with their subject, category and last edit", async () => {
    emails.data = [savedEmail()];
    openList();
    const edited = await rowOf("Forgotten key");
    expect(listedNames()).toEqual([
      "Forgotten key",
      ...CATALOG_NAMES.filter((name) => name !== "Reset password"),
    ]);
    expect(edited.getAllByText("Choose a new password")).not.toHaveLength(0);
    expect(edited.getAllByText("Login and account")).not.toHaveLength(0);
    expect(edited.getAllByText(/Dec 30, 2026/)).not.toHaveLength(0);
    expect(edited.getAllByText(/Ada Admin/)).not.toHaveLength(0);
    expect((await rowOf("Welcome")).getAllByText(/^Never/)).not.toHaveLength(0);
    expect(screen.getByRole("link", { name: "Forgotten key" })).toHaveAttribute(
      "href",
      "/admin/emails/reset_password",
    );
  });

  it("shows ten emails for each page, and a search starts at the first", async () => {
    openList("");
    await screen.findByRole("link", { name: CATALOG_NAMES[0] });
    expect(listedNames()).toEqual(CATALOG_NAMES.slice(0, 10));
    fireEvent.click(screen.getByRole("button", { name: "Go to next page" }));
    await waitFor(() => expect(listedNames()).toEqual(CATALOG_NAMES.slice(10)));
    vi.useFakeTimers();
    searchFor("welcome");
    expect(listedNames()).toEqual(["Welcome"]);
    searchFor("");
    expect(listedNames()).toEqual(CATALOG_NAMES.slice(0, 10));
  });

  it("shows a subject as it is sent, with the name of the app", async () => {
    emails.data = [savedEmail({ subject: "Open {{app_name}} in {{expires_in}}" })];
    openList();
    const welcome = await rowOf("Welcome");
    expect(welcome.getAllByText(`Welcome to ${brand.appName}`)).not.toHaveLength(0);
    const edited = await rowOf("Forgotten key");
    expect(edited.getAllByText(`Open ${brand.appName} in 60 minutes`)).not.toHaveLength(0);
    expect(document.body).not.toHaveTextContent("{{");
  });

  it("finds an email by either of its names, with or without accents and capitals", async () => {
    const [key, code] = ["Forgotten key", "Clave de Recuperación"];
    emails.data = [savedEmail(), savedEmail({ template_key: "sign_in_link", name: code })];
    openList();
    await screen.findByRole("link", { name: key });
    vi.useFakeTimers();
    for (const [text, found] of [
      ["forgotten", key],
      ["clave de recuperacion", code],
      ["RESET pass", key],
      ["recuperación", code],
      ["ey", key],
    ] as const) {
      searchFor(text);
      expect(listedNames()).toEqual([found]);
    }
  });

  it("keeps the category in the address, and combines it with the search", async () => {
    openList("?category=Invitations+and+welcome");
    await screen.findByRole("link", { name: "Welcome" });
    expect(listedNames()).toEqual(["App invitation", "Organization invitation", "Welcome"]);
    vi.useFakeTimers();
    searchFor("organization");
    expect(listedNames()).toEqual(["Organization invitation"]);
  });

  it("filters by the category that an admin picks", async () => {
    openList();
    await screen.findByRole("link", { name: "Welcome" });
    fireEvent.keyDown(screen.getByRole("combobox", { name: "Filter by category" }), {
      key: "Enter",
    });
    fireEvent.click(await screen.findByRole("option", { name: "Security notices" }));
    await waitFor(() =>
      expect(listedNames()).toEqual(["Password changed", "Password paused", "Email changed"]),
    );
  });

  it("lists the latest edit first, and sorts from the first page with the emails nobody edited at the end", async () => {
    emails.data = [
      savedEmail(),
      savedEmail({
        template_key: "welcome",
        name: "Welcome",
        published_at: "2026-12-31T10:00:00Z",
      }),
    ];
    openList("");
    const sort = await screen.findByRole("button", { name: "Last edited" });
    expect(listedNames().slice(0, 2)).toEqual(["Welcome", "Forgotten key"]);
    fireEvent.click(screen.getByRole("button", { name: "Go to next page" }));
    await waitFor(() => expect(listedNames()).not.toContain("Welcome"));
    fireEvent.click(sort);
    await waitFor(() => expect(listedNames().slice(0, 2)).toEqual(["Forgotten key", "Welcome"]));
    expect(screen.getByRole("columnheader", { name: "Last edited" })).toHaveAttribute(
      "aria-sort",
      "ascending",
    );
    fireEvent.click(sort);
    await waitFor(() => expect(listedNames().slice(0, 2)).toEqual(["Welcome", "Forgotten key"]));
  });

  it("says that nothing matches, and clears the search and the category", async () => {
    openList(`${EVERY_EMAIL}&category=Security+notices`);
    await screen.findByRole("link", { name: "Password changed" });
    vi.useFakeTimers();
    searchFor("welcome");
    vi.useRealTimers();
    expect(listedNames()).toEqual([]);
    expect(screen.getAllByText("No matching emails")).not.toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    await waitFor(() => expect(listedNames()).toEqual(CATALOG_NAMES));
    expect(screen.getByRole("textbox", { name: "Search emails" })).toHaveValue("");
  });

  it("marks only an email whose saved text the validator refuses", async () => {
    emails.data = [
      savedEmail({ subject: "Hello {{old_variable}}" }),
      savedEmail({ template_key: "sign_in_link", name: "Good link" }),
      savedEmail({ template_key: "welcome", name: "Welcome", subject: null, body: null }),
    ];
    openList();
    expect((await rowOf("Forgotten key")).getByText("Not in use: has an error")).toBeVisible();
    expect(screen.getAllByText("Not in use: has an error")).toHaveLength(1);
  });

  it("follows the save and the switch of another admin", async () => {
    openList();
    expect(await welcomeSwitch()).toBeChecked();
    emails = { data: [savedEmail()], error: null };
    settings = { data: [settingOf(false)], error: null };
    await act(() => queryClient.invalidateQueries());
    expect(await screen.findByRole("link", { name: "Forgotten key" })).toBeVisible();
    expect(await welcomeSwitch()).not.toBeChecked();
  });

  it("offers to try again when the emails cannot be read", async () => {
    emails = { data: null, error: { code: "42501", message: "down" } };
    openList();
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load the emails");
    emails = { data: [], error: null };
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("link", { name: "Welcome" })).toBeVisible();
  });
});

describe("the status switch", () => {
  it("is on and locked in every email that always goes out", async () => {
    openList();
    expect(await welcomeSwitch()).toBeEnabled();
    const locked = CATALOG.filter(({ send_setting }) => !send_setting);
    expect(locked).not.toHaveLength(0);
    for (const { name } of locked) {
      const send = screen.getByRole("switch", { name: `Send ${name}` });
      expect(send).toBeChecked();
      expect(send).toHaveAttribute("aria-disabled", "true");
      expect(send).toHaveAccessibleDescription(REQUIRED);
      fireEvent.click(send);
      expect(send).toBeChecked();
    }
    expect(saveSetting).not.toHaveBeenCalled();
  });

  it("says why an email cannot be turned off, with the keyboard and with a tap", async () => {
    openList();
    const send = await screen.findByRole("switch", { name: "Send Reset password" });
    expect(screen.queryByRole("tooltip")).toBeNull();
    act(() => send.focus());
    expect(await screen.findByRole("tooltip")).toHaveTextContent(REQUIRED);
    act(() => send.blur());
    await waitFor(() => expect(screen.queryByRole("tooltip")).toBeNull());
    fireEvent.click(send);
    expect(await screen.findByRole("tooltip")).toHaveTextContent(REQUIRED);
  });

  it.each([
    [false, "Welcome email turned off.", "Off"],
    [true, "Welcome email turned on.", "On"],
  ])("saves Welcome as %s on the version that is on screen", async (value, text, state) => {
    settings.data = [settingOf(!value)];
    openList();
    fireEvent.click(await welcomeSwitch());
    await waitFor(() => expect(toast.success).toHaveBeenCalledExactlyOnceWith(text));
    expect(saveSetting).toHaveBeenCalledExactlyOnceWith({
      key: "email_welcome_enabled",
      value,
      expectedUpdatedAt: `welcome-is-${!value}`,
    });
    expect((await rowOf("Welcome")).getByText(state)).toBeVisible();
  });

  it("ignores a press and keeps the focus while its change is saved", async () => {
    const saving = Promise.withResolvers<unknown>();
    saveSetting.mockReturnValue(saving.promise);
    openList();
    const send = await welcomeSwitch();
    send.focus();
    fireEvent.click(send);
    await waitFor(() => expect(send).toHaveAttribute("aria-disabled", "true"));
    expect(send).toBeEnabled();
    expect(send).toHaveFocus();
    fireEvent.click(send);
    saving.resolve(actionFail("forbidden"));
    await waitFor(() => expect(send).toHaveAttribute("aria-disabled", "false"));
    expect(saveSetting).toHaveBeenCalledOnce();
    expect(toast.error).toHaveBeenCalledExactlyOnceWith("Could not update welcome email", {
      description: "You don't have permission to perform this action.",
    });
  });

  it("waits for the new state before it takes another press", async () => {
    saveSetting.mockImplementation(async ({ key, value }) =>
      actionOk({ key, value, description: null, updatedAt: "welcome-is-true" }),
    );
    openList();
    const send = await welcomeSwitch();
    fireEvent.click(send);
    await waitFor(() => expect(toast.success).toHaveBeenCalledOnce());
    fireEvent.click(send);
    expect(send).toHaveAttribute("aria-disabled", "true");
    expect(saveSetting).toHaveBeenCalledOnce();
    settings = { data: [settingOf(false)], error: null };
    await act(() => queryClient.invalidateQueries());
    await waitFor(() => expect(send).toHaveAttribute("aria-disabled", "false"));
  });

  it("is missing with its reason when the setting cannot be read, and the emails stay", async () => {
    settings = { data: null, error: { code: "", message: "Failed to fetch" } };
    openList();
    expect(await screen.findByRole("alert")).toHaveTextContent(ERROR_TEXT.network);
    expect((await rowOf("Welcome")).queryByRole("switch")).toBeNull();
    expect(listedNames()).toEqual(CATALOG_NAMES);
    settings = { data: [settingOf(true)], error: null };
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await welcomeSwitch()).toBeEnabled();
  });
});
