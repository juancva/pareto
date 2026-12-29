import type { ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));

vi.mock("next/cache", () => ({ unstable_cache: (read: () => unknown) => read }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/lib/supabase/anon", () => ({ createAnonServerClient: () => ({ rpc }) }));
vi.mock("@/lib/logging", () => ({ logError: vi.fn() }));
vi.mock("@/lib/auth/logout", () => ({ performLogout: () => new Promise(() => {}) }));

import ErrorPage from "@/app/(auth)/error/page";
import LogoutPage from "@/app/(auth)/logout/page";
import { AuthSplitLayout } from "@/components/auth/auth-split-layout";
import { FALLBACK_APP_NAME } from "@/lib/settings/get-public-app-settings";

const open = async (page: ReactNode) => render(await AuthSplitLayout({ children: page }));

beforeEach(() =>
  rpc.mockResolvedValue({ data: [{ key: "app_name", value: "Acme" }], error: null }),
);

it("names the logo links with the brand text that people see", async () => {
  await open(<div>form</div>);
  const names = screen.getAllByRole("link").map((link) => link.textContent);
  expect(names).toEqual(["Acme", "Acme"]);
  expect(screen.getAllByRole("link", { name: "Acme" })).toHaveLength(2);
});

it.each([
  ["Error", <ErrorPage key="error" searchParams={Promise.resolve({})} />],
  ["Sign out", <LogoutPage key="logout" />],
])("still shows the page %s when the settings cannot be read", async (title, page) => {
  rpc.mockResolvedValue({ data: null, error: { code: "57014", message: "timeout" } });
  await open(page);
  expect(screen.getByRole("heading", { level: 1, name: title })).toBeInTheDocument();
  expect(screen.getAllByRole("link", { name: FALLBACK_APP_NAME })).toHaveLength(2);
});
