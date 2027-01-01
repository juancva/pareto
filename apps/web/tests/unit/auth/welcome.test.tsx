import { beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const { rpc, replace, redirect, requireActiveUserEvenUnnamed } = vi.hoisted(() => ({
  rpc: vi.fn(),
  replace: vi.fn(),
  redirect: vi.fn((url: string) => {
    throw new Error(`redirect to ${url}`);
  }),
  requireActiveUserEvenUnnamed: vi.fn(),
}));

vi.mock("next/navigation", () => ({ redirect, useRouter: () => ({ replace }) }));
vi.mock("@repo/db", () => ({ createClient: () => ({ rpc, auth: { signOut: vi.fn() } }) }));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/logging", () => ({ logError: vi.fn() }));
vi.mock("@/lib/auth/logout", () => ({ performLogout: vi.fn() }));
vi.mock("@/lib/auth/guards", () => ({ requireActiveUserEvenUnnamed }));

import { RAW_PROFILE } from "../../utils/raw-profile";
import Page from "@/app/(auth)/welcome/page";

const UNNAMED = { ...RAW_PROFILE, first_name: null, last_name: null };
const ASKED = "/portal/account/profile";

async function open(returnUrl?: string | string[]) {
  const page = await Page({ searchParams: Promise.resolve({ "return-url": returnUrl }) });
  render(<QueryClientProvider client={new QueryClient()}>{page}</QueryClientProvider>);
}

const type = (label: RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => {
  vi.clearAllMocks();
  requireActiveUserEvenUnnamed.mockResolvedValue({ profile: UNNAMED });
});

it("saves both names, and then opens the page the person asked for", async () => {
  let saved = UNNAMED as Record<string, unknown>;
  rpc.mockImplementation(async (name: string) => {
    if (name === "update_my_profile") {
      saved = { ...RAW_PROFILE, first_name: "Ada", last_name: "Lovelace" };
    }
    return { data: saved, error: null };
  });
  await open(ASKED);
  type(/first name/i, " Ada ");
  type(/last name/i, "Lovelace");
  await waitFor(() => expect(screen.getByRole("button", { name: "Continue" })).toBeEnabled());
  expect(replace).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Continue" }));
  await waitFor(() => expect(replace).toHaveBeenCalledWith(ASKED));
  expect(rpc).toHaveBeenCalledWith(
    "update_my_profile",
    expect.objectContaining({ p_first_name: "Ada", p_last_name: "Lovelace" }),
  );
});

it("keeps the name that an invitation brought, and asks only for the missing one", async () => {
  requireActiveUserEvenUnnamed.mockResolvedValue({ profile: { ...UNNAMED, first_name: "Ada" } });
  await open();
  expect(screen.getByLabelText(/first name/i)).toHaveValue("Ada");
  expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();
});

it.each([
  [ASKED, ASKED],
  ["//evil.example", "/portal"],
  [undefined, "/portal"],
])("sends a person who has a name from %j to %s", async (asked, destination) => {
  requireActiveUserEvenUnnamed.mockResolvedValue({ profile: RAW_PROFILE });
  await expect(open(asked)).rejects.toThrow(`redirect to ${destination}`);
});
