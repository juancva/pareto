import { expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { WorkspaceRole } from "@repo/types/auth";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));

vi.mock("@repo/db", () => ({ createClient: () => ({ rpc }) }));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));

import { WorkspaceNameForm } from "@/components/workspaces/workspace-name-form";
import { RAW_PROFILE } from "../../utils/raw-profile";

it.each<[WorkspaceRole, string | null]>([
  ["owner", "Carlos's workspace"],
  ["admin", null],
])("suggests to an %s the name %j for an empty field", async (workspaceRole, suggested) => {
  rpc.mockResolvedValue({ data: RAW_PROFILE, error: null });
  const client = new QueryClient();
  const workspace = {
    id: "acme",
    publicId: "ws_AcmeSeed11111111",
    name: "Acme",
    updatedAt: RAW_PROFILE.updated_at,
    workspaceRole,
  };
  render(
    <QueryClientProvider client={client}>
      <WorkspaceNameForm workspace={workspace} />
    </QueryClientProvider>,
  );
  await waitFor(() => expect(client.isFetching()).toBe(0));
  expect(screen.getByLabelText("Name").getAttribute("placeholder")).toBe(suggested);
});
