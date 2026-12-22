import type { ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";

const { rpc, upsert } = vi.hoisted(() => ({ rpc: vi.fn(), upsert: vi.fn() }));

vi.mock("@repo/db", () => ({
  createClient: () => {
    const channel = { on: () => channel, subscribe: () => channel };
    const auth = {
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: vi.fn() } } }),
    };
    return { rpc, auth, channel: () => channel, removeChannel: vi.fn() };
  },
}));
vi.mock("@/lib/actions/admin/upsert-legal-page", () => ({ upsertLegalPageAction: upsert }));
vi.mock("@/components/ui/sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/components/rich-text-editor", () => ({
  RichTextEditor: ({ content, onChange }: { content: string; onChange: (v: string) => void }) => (
    <textarea
      aria-label="Text"
      defaultValue={content}
      onChange={(event) => onChange(event.target.value)}
    />
  ),
}));

import { LegalTabContent } from "@/components/admin/settings-tabs/legal-tab";
import { Tabs } from "@/components/ui/tabs";

const page = (contentHtml: string, updatedAt: string) => ({
  slug: "terms",
  title: "Terms of Service",
  content_html: contentHtml,
  is_published: true,
  published_at: null,
  updated_at: updatedAt,
  updated_by: null,
});

beforeEach(() => vi.clearAllMocks());

it("offers the other admin's text after a conflict, without waiting for Realtime", async () => {
  rpc.mockResolvedValue({ data: [page("<p>v1</p>", "2026-05-02T01:00:00Z")], error: null });
  upsert.mockImplementation(async () => {
    rpc.mockResolvedValue({ data: [page("<p>theirs</p>", "2026-05-02T02:00:00Z")], error: null });
    return { data: null, error: { code: "conflict", message: "Changed." } };
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <NuqsTestingAdapter>
      <QueryClientProvider client={client}>
        <Tabs value="legal">{children}</Tabs>
      </QueryClientProvider>
    </NuqsTestingAdapter>
  );
  render(<LegalTabContent />, { wrapper });

  fireEvent.change(await screen.findByLabelText("Text"), { target: { value: "<p>mine</p>" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  fireEvent.click(await screen.findByRole("button", { name: "Load latest" }));
  await waitFor(() => expect(screen.getByLabelText("Text")).toHaveValue("<p>theirs</p>"));
});
