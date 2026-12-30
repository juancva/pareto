import type { ReactNode } from "react";
import { expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/lib/auth/logout", () => ({ performLogout: () => new Promise(() => {}) }));
vi.mock("@/lib/brand", () => ({ brand: { appName: "Acme" } }));

import ErrorPage from "@/app/(auth)/error/page";
import LogoutPage from "@/app/(auth)/logout/page";
import { AuthSplitLayout } from "@/components/auth/auth-split-layout";

const open = (page: ReactNode) => render(<AuthSplitLayout>{page}</AuthSplitLayout>);

it("names the logo links with the brand text that people see", () => {
  open(<div>form</div>);
  const names = screen.getAllByRole("link").map((link) => link.textContent);
  expect(names).toEqual(["Acme", "Acme"]);
  expect(screen.getAllByRole("link", { name: "Acme" })).toHaveLength(2);
});

it.each([
  ["Error", <ErrorPage key="error" searchParams={Promise.resolve({})} />],
  ["Sign out", <LogoutPage key="logout" />],
])("frames the page %s", async (title, page) => {
  open(page);
  expect(await screen.findByRole("heading", { level: 1, name: title })).toBeInTheDocument();
  expect(screen.getAllByRole("link", { name: "Acme" })).toHaveLength(2);
});
