import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));

vi.mock("@repo/db", () => ({
  createClient: () => {
    const channel = { on: () => channel, subscribe: () => channel };
    const auth = {
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: vi.fn() } } }),
    };
    return { rpc, auth, channel: () => channel, removeChannel: vi.fn() };
  },
}));
vi.mock("@/lib/legal/server-actions", () => ({ upsertLegalPageAction: vi.fn() }));
vi.mock("@/components/admin/legal-page-editor", () => ({
  LegalPageEditor: ({
    initialContent,
    updatedAt,
  }: {
    initialContent: string;
    updatedAt: string | null;
  }) => <p>{initialContent === "" && updatedAt === null ? "editor: new" : initialContent}</p>,
}));

import { LegalTabContent } from "@/components/admin/settings-tabs/legal-tab";
import { Tabs } from "@/components/ui/tabs";

const TERMS = {
  slug: "terms",
  title: "Terms",
  content_html: "The terms",
  updated_at: "2026-05-02",
};
const REFUSED = { data: null, error: { code: "PGRST000", message: "raw sql text" } };

function openTab() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <NuqsTestingAdapter>
      <QueryClientProvider client={client}>
        <Tabs value="legal">
          <LegalTabContent />
        </Tabs>
      </QueryClientProvider>
    </NuqsTestingAdapter>,
  );
  return client;
}

beforeEach(() => vi.clearAllMocks());

describe("legal page in the admin settings", () => {
  it("says it is loading instead of opening an empty editor", () => {
    rpc.mockReturnValue(new Promise(() => {}));
    openTab();
    expect(screen.getByRole("status", { name: "Loading Terms of service" })).toBeInTheDocument();
    expect(screen.queryByText("editor: new")).not.toBeInTheDocument();
  });

  it("says why it did not load, and loads it on retry", async () => {
    rpc.mockResolvedValueOnce(REFUSED).mockResolvedValue({ data: [TERMS], error: null });
    openTab();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Could not load Terms of service");
    expect(alert).not.toHaveTextContent("raw");
    expect(screen.queryByText("editor: new")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("The terms")).toBeInTheDocument();
  });

  it("opens an empty editor when nobody has written the page yet", async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    openTab();
    expect(await screen.findByText("editor: new")).toBeInTheDocument();
  });

  it("keeps the editor open when a later refresh fails, says so and offers to retry", async () => {
    rpc.mockResolvedValueOnce({ data: [TERMS], error: null }).mockResolvedValue(REFUSED);
    const client = openTab();
    await screen.findByText("The terms");
    await act(() => client.refetchQueries());
    expect(await screen.findByText(/^Could not refresh Terms of service/)).toBeVisible();
    expect(screen.getByText("The terms")).toBeInTheDocument();

    const newer = { ...TERMS, content_html: "The newer terms" };
    rpc.mockResolvedValue({ data: [newer], error: null });
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("The newer terms")).toBeInTheDocument();
    expect(screen.queryByText(/^Could not refresh/)).toBeNull();
  });
});
