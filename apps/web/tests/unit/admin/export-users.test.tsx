import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";

const { rpc, reportError } = vi.hoisted(() => ({ rpc: vi.fn(), reportError: vi.fn() }));

vi.mock("@repo/db", () => ({ createClient: () => ({ rpc: withOnePendingInvitation(rpc) }) }));
vi.mock("@/lib/observability", () => ({ reportError }));
vi.mock("@/lib/admin/server-actions", () => ({}));

import { errorText } from "@repo/db/errors";
import { ManagedUsers } from "@/components/admin/managed-users";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { rawUsersPage, withOnePendingInvitation } from "../../utils/raw-admin-user";

vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);
window.matchMedia = vi.fn().mockReturnValue({
  matches: false,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
});

const ANA = {
  first_name: "Ana",
  last_name: "Nolan",
  email: "ana@example.test",
  app_role: "standard",
  is_active: true,
  last_active_at: null,
  last_sign_in_at: null,
  created_at: "2025-02-01T00:00:00+00:00",
};

const reply = vi.fn();
const files: { name: string; blob: Blob }[] = [];

function open(searchParams = "") {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const page = (content: ReactNode) => (
    <NuqsTestingAdapter searchParams={searchParams} hasMemory>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>{content}</TooltipProvider>
        <Toaster />
      </QueryClientProvider>
    </NuqsTestingAdapter>
  );
  const { rerender } = render(page(<ManagedUsers currentUserId="me" />));
  return { leave: () => rerender(page(null)) };
}

const exportButton = () => screen.getByRole("button", { name: "Export CSV" });

async function textOf(blob: Blob) {
  const reader = new FileReader();
  await new Promise((done) => {
    reader.onload = done;
    reader.readAsArrayBuffer(blob);
  });
  return new TextDecoder("utf-8", { ignoreBOM: true }).decode(reader.result as ArrayBuffer);
}

async function exportedText() {
  fireEvent.click(exportButton());
  await waitFor(() => expect(files).toHaveLength(1));
  return textOf(files[0]!.blob);
}

function cellsOf(text: string, separator: string): string[] {
  const cells: string[] = [];
  let cell = "";
  let isQuoted = false;
  let isNew = true;
  for (let at = text.startsWith("\uFEFF") ? 1 : 0; at < text.length; at++) {
    const character = text[at]!;
    if (isQuoted && character === '"' && text[at + 1] === '"') {
      cell += text[at++];
    } else if (character === '"' && (isQuoted || isNew)) {
      isQuoted = !isQuoted;
      isNew = false;
    } else if (!isQuoted && [separator, "\r", "\n"].includes(character)) {
      cells.push(cell);
      cell = "";
      isNew = true;
    } else {
      cell += character;
      isNew = false;
    }
  }
  return [...cells, cell];
}

const fileWith = async (user: Partial<typeof ANA>) => {
  reply.mockResolvedValue({ data: [{ ...ANA, ...user }], error: null });
  open();
  return exportedText();
};

beforeEach(() => {
  files.length = 0;
  reply.mockReset().mockResolvedValue({ data: [ANA], error: null });
  reportError.mockReset();
  rpc
    .mockReset()
    .mockImplementation(async (name: string) =>
      name === "export_admin_users" ? reply() : rawUsersPage([], 0),
    );
  const blobs = new Map<string, Blob>();
  URL.createObjectURL = vi.fn((blob: Blob) => {
    const url = `blob:${blobs.size}`;
    blobs.set(url, blob);
    return url;
  });
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    files.push({ name: this.download, blob: blobs.get(this.href)! });
  });
});

afterEach(() => vi.restoreAllMocks());

describe("Export CSV", () => {
  it("writes every column of the table with its name, the name in two and dates in UTC", async () => {
    reply.mockResolvedValue({
      data: [
        {
          ...ANA,
          app_role: "admin",
          is_active: false,
          last_active_at: "2026-03-04T05:06:07.891234+00:00",
          last_sign_in_at: "2026-03-04T00:00:00-05:00",
        },
        { ...ANA, first_name: null, last_name: null, email: "leo@example.test" },
      ],
      error: null,
    });
    open();
    const [header, ...rows] = (await exportedText()).split("\r\n");
    expect(header).toBe(
      '\uFEFF"First name","Last name","Email","Role","Status","Last active","Last login","Joined"',
    );
    expect(rows).toEqual([
      '"Ana","Nolan","ana@example.test","Admin","Deactivated","2026-03-04T05:06:07.891Z","2026-03-04T05:00:00.000Z","2025-02-01T00:00:00.000Z"',
      '"","","leo@example.test","Standard","Active","","","2025-02-01T00:00:00.000Z"',
      "",
    ]);

    const titles = screen.getAllByRole("columnheader").map(({ textContent }) => textContent);
    expect(titles).toEqual([
      "User",
      ...header!
        .split(",")
        .slice(3)
        .map((name) => name.slice(1, -1)),
      "Actions",
    ]);
  });

  it.each([
    ["Zoë Peña", '"Zoë Peña"'],
    ['Ana "Annie"', '"Ana ""Annie"""'],
    ["Nolan, Jr; III", '"Nolan, Jr; III"'],
    ["two\nlines", '"two\nlines"'],
  ])("keeps the text %j in one cell", async (first_name, cell) => {
    expect(await fileWith({ first_name })).toContain(`\r\n${cell},"Nolan"`);
  });

  it.each(["=1+1", "+1", "-1", "@SUM(A1)", '=HYPERLINK("x")'])(
    "keeps the cell %j as text",
    async (last_name) => {
      const cell = `"'${last_name.replaceAll('"', '""')}"`;
      expect(await fileWith({ last_name })).toContain(`"Ana",${cell},"ana@example.test"`);
    },
  );

  it.each([
    "\t=1",
    "\r=1",
    "x;=1+1;y",
    "x;+1",
    'x;"=1+1;y',
    'x;""@SUM(A1);y',
    "x\t-1",
    "x\n=1+1",
    "x\r\n=1+1",
  ])("opens no formula from %j, whatever the list separator of the system", async (last_name) => {
    const text = await fileWith({ last_name });
    for (const separator of [",", ";", "\t"]) {
      expect(cellsOf(text, separator).filter((cell) => /^[=+\-@\t\r]/.test(cell))).toEqual([]);
    }
  });

  it("asks for the search and filters of the list, and names the file by its day only", async () => {
    open("?role=admin&status=deactivated&page=3");
    fireEvent.change(screen.getByRole("textbox", { name: "Search users" }), {
      target: { value: "peterson" },
    });
    await waitFor(() =>
      expect(rpc).toHaveBeenLastCalledWith(
        "get_admin_users",
        expect.objectContaining({ p_search: "peterson" }),
      ),
    );
    await exportedText();
    expect(rpc).toHaveBeenCalledWith("export_admin_users", {
      p_search: "peterson",
      p_role: "admin",
      p_status: "deactivated",
    });
    expect(files[0]!.name).toMatch(/^users-\d{4}-\d\d-\d\d\.csv$/);
  });

  it("waits until the search on screen is the one of the list, and exports that one", async () => {
    open();
    const type = (value: string) =>
      fireEvent.change(screen.getByRole("textbox", { name: "Search users" }), {
        target: { value },
      });
    type("pe");
    expect(exportButton()).toBeEnabled();
    type("peterson");
    expect(exportButton()).toBeDisabled();
    fireEvent.click(exportButton());
    await waitFor(() => expect(exportButton()).toBeEnabled());
    expect(rpc).not.toHaveBeenCalledWith("export_admin_users", expect.anything());

    type("pe");
    expect(exportButton()).toBeDisabled();
    type("peterson");
    expect(exportButton()).toBeEnabled();
    await exportedText();
    expect(rpc).toHaveBeenCalledWith(
      "export_admin_users",
      expect.objectContaining({ p_search: "peterson" }),
    );
  });

  it("can export again at once when the filters are cleared before the search starts", () => {
    open("?role=admin");
    fireEvent.change(screen.getByRole("textbox", { name: "Search users" }), {
      target: { value: "peterson" },
    });
    expect(exportButton()).toBeDisabled();
    fireEvent.click(screen.getAllByRole("button", { name: "Clear filters" })[0]!);
    expect(screen.getByRole("textbox", { name: "Search users" })).toHaveValue("");
    expect(exportButton()).toBeEnabled();
  });

  it("asks to filter when too many Users match, and gives no file", async () => {
    reply.mockResolvedValue({ data: null, error: { code: "EXP01", message: "More than 20000" } });
    open();
    fireEvent.click(exportButton());
    expect(
      await screen.findByText(
        "Too many users to export at once. Filter by search, role or status, and try again.",
      ),
    ).toBeInTheDocument();
    expect(files).toEqual([]);
    expect(reportError).not.toHaveBeenCalled();
  });

  it("runs once while it is working, and can run again after a failure", async () => {
    const slow = Promise.withResolvers<unknown>();
    reply.mockReturnValue(slow.promise);
    open();
    fireEvent.click(exportButton());
    await waitFor(() => expect(exportButton()).toBeDisabled());
    slow.resolve({ data: null, error: { code: "", message: "TypeError: Failed to fetch" } });
    expect(await screen.findByText(/^Network error/)).toBeInTheDocument();
    expect(exportButton()).toBeEnabled();
    expect(files).toEqual([]);

    reply.mockResolvedValue({ data: [ANA], error: null });
    expect(await exportedText()).toContain('"ana@example.test"');
  });

  it("says that it failed even after the person leaves the page", async () => {
    const slow = Promise.withResolvers<unknown>();
    reply.mockReturnValue(slow.promise);
    const { leave } = open();
    fireEvent.click(exportButton());
    await waitFor(() => expect(reply).toHaveBeenCalledOnce());
    leave();
    slow.resolve({ data: null, error: { code: "42501", message: "denied" } });
    expect(await screen.findByText(errorText({ code: "42501" }))).toBeInTheDocument();
  });
});
