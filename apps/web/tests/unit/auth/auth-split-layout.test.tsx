import { expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("@/lib/settings/get-public-app-settings", () => ({
  getPublicAppSettings: vi.fn(async () => ({ appName: "Pareto" })),
}));
vi.mock("@/components/app-logo", () => ({ AppLogo: () => <svg aria-hidden="true" /> }));

import { AuthSplitLayout } from "@/components/auth/auth-split-layout";

it("names the logo links with the brand text that people see", async () => {
  render(await AuthSplitLayout({ children: <div>form</div> }));

  const names = screen.getAllByRole("link").map((link) => link.textContent);
  expect(names).toEqual(["Pareto", "Pareto"]);
  expect(screen.getAllByRole("link", { name: "Pareto" })).toHaveLength(2);
});
