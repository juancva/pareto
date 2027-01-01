import { beforeEach, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const { rpc, replace } = vi.hoisted(() => ({ rpc: vi.fn(), replace: vi.fn() }));

vi.mock("next/navigation", () => {
  const router = { replace };
  return { useRouter: () => router };
});
vi.mock("@repo/db", () => ({ createClient: () => ({ rpc }) }));
vi.mock("@/components/ui/sonner", () => ({ toast: { error: vi.fn() } }));

import { profileKeys } from "@repo/hooks";
import type { AppRole } from "@repo/types/auth";
import { AdminGate } from "@/components/admin/admin-gate";
import { RAW_PROFILE } from "../../utils/raw-profile";

let client: QueryClient;

const serverSays = (app_role: AppRole) =>
  rpc.mockResolvedValue({ data: { ...RAW_PROFILE, app_role }, error: null });
const hearChange = () => act(() => client.invalidateQueries({ queryKey: profileKeys.mine() }));
const people = () => screen.queryByText("The people of the app");

beforeEach(async () => {
  vi.clearAllMocks();
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  serverSays("admin");
  render(
    <QueryClientProvider client={client}>
      <AdminGate>The people of the app</AdminGate>
    </QueryClientProvider>,
  );
  await act(async () => {});
});

it("hides the page of an App Admin who loses the role, and takes them to the app", async () => {
  expect(people()).toBeInTheDocument();
  serverSays("standard");
  await hearChange();
  await waitFor(() => expect(people()).not.toBeInTheDocument());
  await waitFor(() => expect(replace).toHaveBeenCalledExactlyOnceWith("/portal"));
});

it("lets in a person whose new role this tab has not read yet", async () => {
  act(() =>
    client.setQueryData<object>(profileKeys.mine(), (mine) => ({ ...mine, appRole: "standard" })),
  );
  await waitFor(() => expect(people()).toBeInTheDocument());
  expect(rpc).toHaveBeenCalledTimes(2);
  expect(replace).not.toHaveBeenCalled();
});
