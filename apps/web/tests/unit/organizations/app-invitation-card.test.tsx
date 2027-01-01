import { beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const { rpc, replace } = vi.hoisted(() => ({ rpc: vi.fn(), replace: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));
vi.mock("@repo/db", () => ({ createClient: () => ({ rpc }) }));
vi.mock("@/lib/auth/logout", () => ({ performLogout: vi.fn() }));

import type { AppRole } from "@repo/types/auth";
import { InvitationCard } from "@/components/organizations/invitation-card";
import { brand } from "@/lib/brand";
import { RAW_PROFILE } from "../../utils/raw-profile";

const cookieWritten = vi.spyOn(document, "cookie", "set");

async function openInvitation(offered: AppRole, current: AppRole = "standard") {
  rpc.mockImplementation(async (name: string) => {
    switch (name) {
      case "get_my_profile":
        return { data: { ...RAW_PROFILE, app_role: current }, error: null };
      case "get_my_invitation":
        return {
          data: {
            app_role: offered,
            invited_by: "ada@example.test",
            expires_at: "2099-01-01T12:00:00+00:00",
          },
          error: null,
        };
      default:
        return { data: null, error: null };
    }
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <InvitationCard code="c0de" />
    </QueryClientProvider>,
  );
  await screen.findByRole("heading", { name: `Join ${brand.appName}` });
}

const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

beforeEach(() => vi.clearAllMocks());

it.each([
  ["admin", "an Admin"],
  ["standard", "a Standard user"],
] as const)("says who invites, the role %s and which account is open", async (offered, role) => {
  await openInvitation(offered);
  expect(
    screen.getByText(
      `ada@example.test invited you to be ${role}. You are logged in as ${RAW_PROFILE.email}.`,
    ),
  ).toBeInTheDocument();
});

it.each([
  ["Accept invitation", "admin", "standard", "/admin/dashboard"],
  ["Accept invitation", "standard", "standard", "/portal"],
  ["Accept invitation", "standard", "admin", "/admin/dashboard"],
  ["Decline invitation", "admin", "standard", "/portal"],
  ["Decline invitation", "standard", "admin", "/admin/dashboard"],
] as const)(
  "after %s to be %s, a person who is %s goes to %s",
  async (button, offered, current, home) => {
    await openInvitation(offered, current);
    press(button);
    await waitFor(() => expect(replace).toHaveBeenCalledExactlyOnceWith(home));
    expect(rpc).toHaveBeenCalledWith("answer_my_invitation", {
      p_code: "c0de",
      p_accept: button === "Accept invitation",
    });
    expect(cookieWritten).not.toHaveBeenCalled();
  },
);
