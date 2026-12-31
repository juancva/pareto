import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { QueryClient } from "@tanstack/react-query";
import { AppError } from "@repo/db/errors";

const { callFunction, rpc, toast, useOffline } = vi.hoisted(() => ({
  callFunction: vi.fn(),
  rpc: vi.fn(),
  toast: { success: vi.fn(), error: vi.fn(), dismiss: vi.fn() },
  useOffline: vi.fn(() => false),
}));
vi.mock("next/offline", () => ({ useOffline }));
vi.mock("@repo/db/call-function", () => ({ callFunction }));
vi.mock("@repo/db", async (original) => ({ ...(await original()), createClient: () => ({ rpc }) }));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/lib/env", () => ({ env: { NEXT_PUBLIC_SITE_URL: "https://app.example.com" } }));
vi.mock("@/components/ui/sonner", () => ({ toast }));

import { brand } from "@/lib/brand";
import { openEmailEditor, type } from "@/tests/utils/email-editor";
import { stubEditorLayout } from "@/tests/utils/stub-editor-layout";

const ORIGINAL_SUBJECT = "Reset your password";

interface Saved {
  version: number;
  subject: string | null;
  by: string | null;
}

const textOf = (subject: string | null) => ({
  subject,
  body: subject && { type: "doc", content: [{ type: "emailButton" }] },
  button_label: subject && "Choose",
  button_url: null,
});
const isOlderThan = (cursor?: string) => (saved: Saved) =>
  !cursor || saved.version < Number(cursor);

let versions: Saved[];
let pageSize: number;
let refusedPreview: { subject: string; message: string } | null;
let queryClient: QueryClient;
const failing = new Set<string>();

const REPLIES: Record<string, (args: { p_cursor?: string; p_version?: number }) => unknown> = {
  get_email_templates: () =>
    versions.slice(0, 1).map(({ version, subject, by }) => ({
      template_key: "reset_password",
      version,
      name: "Our reset email",
      ...textOf(subject),
      published_at: `2026-12-${10 + version}T10:00:00Z`,
      published_by_name: by,
    })),
  get_email_template_history: ({ p_cursor }) => {
    const rest = versions.filter(isOlderThan(p_cursor));
    const page = rest.slice(0, pageSize);
    const hasMore = rest.length > pageSize;
    return {
      data: page.map(({ version, subject, by }) => ({
        version,
        is_original: subject === null,
        published_at: `2026-12-${10 + version}T10:00:00Z`,
        published_by_name: by,
      })),
      has_more: hasMore,
      next_cursor: hasMore ? String(page.at(-1)?.version) : null,
    };
  },
  get_email_template_version: ({ p_version }) =>
    textOf(versions.find(({ version }) => version === p_version)!.subject),
};

beforeAll(stubEditorLayout);

beforeEach(() => {
  versions = [
    { version: 3, subject: "Third", by: "Rachel Peterson" },
    { version: 2, subject: null, by: "Daniel Ortiz" },
    { version: 1, subject: "First", by: null },
  ];
  pageSize = 20;
  refusedPreview = null;
  failing.clear();
  rpc.mockImplementation(async (name: string, args = {}) =>
    failing.has(name)
      ? { data: null, error: { code: "XX000", message: "down" } }
      : { data: REPLIES[name]!(args), error: null },
  );
  callFunction.mockImplementation(async (_name, { action, content }) => {
    if (action === "save") return { data: { version: versions[0]!.version + 1 }, error: null };
    const { subject } = content;
    if (subject !== refusedPreview?.subject) {
      return { data: { html: `<p>${subject}</p>` }, error: null };
    }
    return { data: { problems: [{ message: refusedPreview?.message }] }, error: null };
  });
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});

afterEach(() => vi.clearAllMocks());

const historyButton = () => screen.getByRole("button", { name: "History" });
const dialog = () => screen.findByRole("dialog", { name: "Version history" });
const row = async (name: RegExp) =>
  within(await screen.findByRole("group", { name: "Versions" })).findByRole("button", { name });
const rowNames = async () => {
  await row(/Original/);
  const list = screen.getByRole("group", { name: "Versions" });
  return within(list)
    .getAllByRole("button")
    .map((button) => button.textContent);
};
const restoreButton = () => screen.getByRole("button", { name: "Restore this version" });
const subject = () => screen.getByRole("textbox", { name: "Subject" });
const saves = () =>
  callFunction.mock.calls.map(([, body]) => body).filter(({ action }) => action === "save");
const previewed = () => {
  const frame = screen.queryByTitle<HTMLIFrameElement>("Preview of this version");
  if (frame) fireEvent.load(frame);
  return frame?.contentDocument?.body.textContent;
};
const readsOf = (name: string) => rpc.mock.calls.filter(([read]) => read === name);

function refuseSavesOfAnOlderVersion() {
  const answer = callFunction.getMockImplementation()!;
  callFunction.mockImplementation(async (name, body) => {
    if (body.action === "save" && body.version !== versions[0]!.version) {
      throw new AppError("conflict");
    }
    return answer(name, body);
  });
}

const openEditor = () => openEmailEditor("reset_password", { queryClient });

async function openHistory() {
  await openEditor();
  historyButton().focus();
  fireEvent.click(historyButton());
  await dialog();
  await row(/Original/);
}

const pick = async (name: RegExp) => fireEvent.click(await row(name));
async function restore() {
  await waitFor(() => expect(restoreButton()).toBeEnabled());
  fireEvent.click(restoreButton());
}

describe("the history of an email", () => {
  it("lists the versions with date and author, and the original last", async () => {
    await openHistory();
    await row(/Dec 13/);
    expect(await rowNames()).toEqual([
      expect.stringMatching(/Dec 13, 2026.*In useRachel Peterson$/),
      expect.stringMatching(/Dec 12, 2026.*Daniel Ortiz, with the original text$/),
      expect.stringMatching(/Dec 11, 2026.*Deleted user$/),
      "OriginalAlways today's text in code",
    ]);
  });

  it("closes the toast of the last save, which would cover its header", async () => {
    await openEditor();
    type("Subject", "Saved just now");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    const [, { id }] = toast.success.mock.calls[0]!;
    fireEvent.click(historyButton());
    await dialog();
    expect(toast.dismiss).toHaveBeenCalledWith(id);
  });

  it("says that the connection is lost, because it covers the page header", async () => {
    await openHistory();
    expect(await dialog()).not.toHaveTextContent("Connection lost");
    useOffline.mockReturnValue(true);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    fireEvent.click(historyButton());
    expect(await dialog()).toHaveTextContent("Connection lost");
    useOffline.mockReturnValue(false);
  });

  it("marks one version in use: the newest, or the original when nothing was saved", async () => {
    versions = versions.slice(1);
    await openHistory();
    await row(/Dec 12/);
    const inUse = async () => (await rowNames()).filter((name) => name?.includes("In use"));
    expect(await inUse()).toEqual([expect.stringMatching(/Dec 12, 2026/)]);
    versions = [];
    await act(() => queryClient.invalidateQueries());
    await waitFor(async () => expect(await inUse()).toEqual([expect.stringMatching(/^Original/)]));
  });

  it("reads a text only when its version is opened, and shows its preview", async () => {
    await openHistory();
    expect(readsOf("get_email_template_version")).toHaveLength(1);
    await pick(/Dec 11/);
    await waitFor(() => expect(previewed()).toBe("First"));
    expect(screen.getByTitle("Preview of this version")).toHaveAttribute(
      "sandbox",
      "allow-same-origin",
    );
    expect(readsOf("get_email_template_version")).toHaveLength(2);
  });

  it("shows the subject of the opened version as a person receives it", async () => {
    versions[2] = { version: 1, subject: "Reset it in {{app_name}}", by: null };
    await openHistory();
    await pick(/Dec 11/);
    const preview = screen.getByRole("region", { name: "Preview of the version" });
    expect(await within(preview).findByText(`Reset it in ${brand.appName}`)).toBeVisible();
    expect(within(preview).queryByText("Link of the button")).toBeNull();
  });

  it("keeps the chosen device from one version to the next", async () => {
    await openHistory();
    const width = async (px: string) =>
      expect(await screen.findByTitle("Preview of this version")).toHaveStyle({ width: px });
    await width("600px");
    fireEvent.click(screen.getByRole("button", { name: "Mobile" }));
    await width("375px");
    await pick(/Dec 11/);
    await width("375px");
  });

  it("reaches older versions page by page, with the original at the end", async () => {
    pageSize = 2;
    await openHistory();
    fireEvent.click(await screen.findByRole("button", { name: "Older" }));
    await row(/Dec 11/);
    expect((await rowNames())[1]).toMatch(/^Original/);
    expect(screen.getByRole("button", { name: "Older" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Newer" }));
    expect(await row(/Dec 13/)).toBeVisible();
  });

  it("offers to try again when the versions or a text cannot be read", async () => {
    failing.add("get_email_template_history").add("get_email_template_version");
    await openEditor();
    fireEvent.click(historyButton());
    expect(await screen.findByText("Could not load the versions")).toBeVisible();
    expect(await screen.findByText("Could not load this version")).toBeVisible();
    expect(restoreButton()).toBeDisabled();
    failing.clear();
    for (const button of screen.getAllByRole("button", { name: "Try again" })) {
      fireEvent.click(button);
    }
    expect(await row(/Dec 13/)).toBeVisible();
    expect(await screen.findByTitle("Preview of this version")).toBeVisible();
  });

  it("shows a save of another admin without closing or changing what is open", async () => {
    await openHistory();
    await pick(/Dec 11/);
    versions = [{ version: 4, subject: "Fourth", by: "Ana Lopez" }, ...versions];
    await act(() => queryClient.invalidateQueries());
    expect(await row(/Dec 14.*In use/)).toBeVisible();
    expect(await row(/Dec 11/)).toHaveAttribute("aria-pressed", "true");
    expect(await row(/Dec 13/)).not.toHaveTextContent("In use");
  });

  it("says that the version in use is already in the editor", async () => {
    await openHistory();
    expect(await screen.findByText("This version is in use.")).toBeVisible();
    expect(restoreButton()).toBeDisabled();
  });

  it("marks the original in use while the newest version has an error", async () => {
    versions[0] = { version: 3, subject: "For {{first_name}}", by: null };
    await openHistory();
    expect(await row(/^Original/)).toHaveTextContent("In use");
    expect(await row(/Dec 13/)).not.toHaveTextContent("In use");
    expect(await row(/Dec 13/)).toHaveAttribute("aria-pressed", "true");
    expect(await screen.findByText("The editor already has this text.")).toBeVisible();
    expect(screen.queryByText("This version is in use.")).toBeNull();
  });

  it("opens one version at a time on a phone, and Back returns to its row", async () => {
    await openHistory();
    expect(screen.queryByRole("button", { name: "Back to the versions" })).toBeNull();
    await pick(/Dec 11/);
    expect(await dialog()).toHaveAccessibleDescription(/Dec 11, 2026/);
    const back = screen.getByRole("button", { name: "Back to the versions" });
    expect(back).toHaveFocus();
    fireEvent.click(back);
    expect(await row(/Dec 11/)).toHaveFocus();
    expect(await dialog()).toHaveAccessibleDescription("Our reset email");
  });

  it("gives the focus back to History when it closes", async () => {
    await openHistory();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(historyButton()).toHaveFocus());
  });
});

describe("restoring a version of an email", () => {
  it("fills the editor, keeps the name, and saves nothing until Save", async () => {
    await openHistory();
    await pick(/Dec 11/);
    await restore();
    await waitFor(() => expect(subject()).toHaveTextContent("First"));
    expect(screen.getByRole("textbox", { name: "Template name" })).toHaveValue("Our reset email");
    expect(screen.getByText("Not saved yet")).toBeVisible();
    expect(saves()).toEqual([]);
    await waitFor(() => expect(historyButton()).toHaveFocus());

    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(saves()).toHaveLength(1));
    expect(saves()[0]).toMatchObject({
      name: "Our reset email",
      version: 3,
      content: { subject: "First", button_label: "Choose" },
    });
  });

  it.each([/^Original/, /Dec 12/])("puts back today's original from %s", async (name) => {
    await openHistory();
    await pick(name);
    await restore();
    await waitFor(() => expect(subject()).toHaveTextContent(ORIGINAL_SUBJECT));
    const read = readsOf("get_email_template_version").map(([, args]) => args.p_version);
    expect(read).not.toContain(0);
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
  });

  it("asks before it replaces unsaved changes, and goes back to the version on Cancel", async () => {
    await openEditor();
    type("Subject", "Mine");
    fireEvent.click(historyButton());
    await pick(/Dec 11/);
    await restore();
    const question = await screen.findByRole("alertdialog", {
      name: "Replace your unsaved changes?",
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(within(question).getByRole("button", { name: "Cancel" }));
    await dialog();
    expect(await row(/Dec 11/)).toHaveAttribute("aria-pressed", "true");
    expect(document.querySelector("[aria-label=Subject]")).toHaveTextContent("Mine");

    await restore();
    fireEvent.click(await screen.findByRole("button", { name: "Replace" }));
    await waitFor(() => expect(subject()).toHaveTextContent("First"));
    await waitFor(() => expect(historyButton()).toHaveFocus());
  });

  it("goes back to the page of the version on Cancel, and to the first page when it opens again", async () => {
    pageSize = 2;
    await openEditor();
    type("Subject", "Mine");
    fireEvent.click(historyButton());
    await row(/Dec 13/);
    fireEvent.click(screen.getByRole("button", { name: "Older" }));
    await pick(/Dec 11/);
    await restore();
    const question = await screen.findByRole("alertdialog");
    fireEvent.click(within(question).getByRole("button", { name: "Cancel" }));
    await dialog();
    expect(await row(/Dec 11/)).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.click(historyButton());
    expect(await row(/Dec 13/)).toHaveAttribute("aria-pressed", "true");
  });

  it("goes back to the version it opened with on Cancel, although another admin saved", async () => {
    await openEditor();
    type("Subject", "Mine");
    fireEvent.click(historyButton());
    await restore();
    const question = await screen.findByRole("alertdialog");
    versions = [{ version: 4, subject: "Fourth", by: "Ana Lopez" }, ...versions];
    await act(() => queryClient.invalidateQueries());
    fireEvent.click(within(question).getByRole("button", { name: "Cancel" }));
    expect(await row(/Dec 14.*In use/)).toHaveAttribute("aria-pressed", "false");
    expect(await row(/Dec 13/)).toHaveAttribute("aria-pressed", "true");
  });

  it("keeps the chosen text over a newer version, also when it is the text it started from", async () => {
    await openEditor();
    type("Subject", "Mine");
    versions = [{ version: 4, subject: "Fourth", by: "Ana Lopez" }, ...versions];
    await act(() => queryClient.invalidateQueries());
    fireEvent.click(historyButton());
    await pick(/Dec 13/);
    await restore();
    fireEvent.click(await screen.findByRole("button", { name: "Replace" }));
    await waitFor(() => expect(subject()).toHaveTextContent("Third"));
    refuseSavesOfAnOlderVersion();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    fireEvent.click(await screen.findByRole("button", { name: "Load latest" }));
    await waitFor(() => expect(subject()).toHaveTextContent("Fourth"));
    expect(screen.queryByText("Not saved yet")).toBeNull();
  });

  it("restores nothing while a save is on its way", async () => {
    const saving = Promise.withResolvers<unknown>();
    const answer = callFunction.getMockImplementation()!;
    callFunction.mockImplementation((name, body) =>
      body.action === "save" ? saving.promise : answer(name, body),
    );
    await openEditor();
    type("Subject", "Mine");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    fireEvent.click(historyButton());
    await pick(/Dec 11/);
    await screen.findByTitle("Preview of this version");
    expect(restoreButton()).toBeDisabled();
    saving.resolve({ data: { version: 4 }, error: null });
    await restore();
    await waitFor(() => expect(subject()).toHaveTextContent("First"));
  });

  it("can be saved after a conflict: load the latest, then restore", async () => {
    await openEditor();
    type("Subject", "Mine");
    versions = [{ version: 4, subject: "Fourth", by: "Ana Lopez" }, ...versions];
    refuseSavesOfAnOlderVersion();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    fireEvent.click(await screen.findByRole("button", { name: "Load latest" }));
    await waitFor(() => expect(subject()).toHaveTextContent("Fourth"));
    fireEvent.click(historyButton());
    await pick(/Dec 11/);
    await restore();
    await waitFor(() => expect(subject()).toHaveTextContent("First"));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(saves()).toHaveLength(2));
    expect(saves()[1]).toMatchObject({ version: 4, content: { subject: "First" } });
  });

  it("saves over the version that was in use when it was restored", async () => {
    await openHistory();
    await pick(/Dec 11/);
    versions = [{ version: 4, subject: "Fourth", by: "Ana Lopez" }, ...versions];
    await act(() => queryClient.invalidateQueries());
    await row(/Dec 14.*In use/);
    await restore();
    await waitFor(() => expect(subject()).toHaveTextContent("First"));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(saves()[0]?.version).toBe(4));
  });

  it("restores a version with an error to repair it, and blocks Save until then", async () => {
    const message = "The server refuses this version.";
    versions[2] = { version: 1, subject: "For {{first_name}}", by: null };
    refusedPreview = { subject: "For {{first_name}}", message };
    await openHistory();
    await pick(/Dec 11/);
    expect(await screen.findByText("Has an error")).toBeVisible();
    expect(screen.getByText(message)).toBeVisible();
    await restore();
    await waitFor(() => expect(subject()).toHaveTextContent("For {{first_name}}"));
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    type("Subject", "For you");
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
  });
});
