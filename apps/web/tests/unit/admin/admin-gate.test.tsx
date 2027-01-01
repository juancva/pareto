import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import {
  dehydrate,
  HydrationBoundary,
  QueryClient,
  QueryClientProvider,
  type DehydratedState,
} from "@tanstack/react-query";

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

async function openAdmin(fromServer?: DehydratedState) {
  render(
    <QueryClientProvider client={client}>
      <HydrationBoundary state={fromServer}>
        <AdminGate>The people of the app</AdminGate>
      </HydrationBoundary>
    </QueryClientProvider>,
  );
  await settle();
}

const settle = () => act(() => vi.advanceTimersByTimeAsync(100));
const earlierPageReadStandard = () =>
  client.setQueryData<object>(profileKeys.mine(), { appRole: "standard" });

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});
afterEach(() => {
  vi.useRealTimers();
});

it("hides the page of an App Admin who loses the role, and takes them to the app", async () => {
  serverSays("admin");
  await openAdmin();
  expect(people()).toBeInTheDocument();
  serverSays("standard");
  await hearChange();
  await settle();
  expect(people()).not.toBeInTheDocument();
  expect(replace).toHaveBeenCalledExactlyOnceWith("/portal");
  expect(rpc).toHaveBeenCalledTimes(2);
});

it("lets in a person whose new role this tab has not read yet", async () => {
  earlierPageReadStandard();
  serverSays("admin");
  await openAdmin();
  expect(people()).toBeInTheDocument();
  expect(rpc).toHaveBeenCalledTimes(1);
  expect(replace).not.toHaveBeenCalled();
});

it("takes nobody out without an answer, and offers to ask again", async () => {
  earlierPageReadStandard();
  rpc.mockResolvedValue({ data: null, error: { code: "XX000", message: "down" } });
  await openAdmin();
  expect(people()).not.toBeInTheDocument();
  expect(rpc).toHaveBeenCalledTimes(1);
  expect(replace).not.toHaveBeenCalled();

  serverSays("standard");
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await settle();
  expect(replace).toHaveBeenCalledExactlyOnceWith("/portal");
  expect(rpc).toHaveBeenCalledTimes(2);
});

it("takes out an App Admin of a tab that read the role many times before", async () => {
  for (const updatedAt of [1, 2, 3, 4]) {
    client.setQueryData<object>(profileKeys.mine(), { appRole: "admin" }, { updatedAt });
  }
  const server = new QueryClient();
  server.setQueryData<object>(profileKeys.mine(), { appRole: "admin" });
  serverSays("admin");
  await openAdmin(dehydrate(server));
  serverSays("standard");
  await hearChange();
  await settle();
  expect(replace).toHaveBeenCalledExactlyOnceWith("/portal");
});
