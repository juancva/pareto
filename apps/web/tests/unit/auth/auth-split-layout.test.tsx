import { expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("@/lib/brand", () => ({ brand: { appName: "Acme" } }));

import { AuthSplitLayout } from "@/components/auth/auth-split-layout";

it("shows the page, and names the logo links with the brand text that people see", () => {
  render(<AuthSplitLayout>The form</AuthSplitLayout>);
  expect(screen.getByText("The form")).toBeInTheDocument();
  const names = screen.getAllByRole("link").map((link) => link.textContent);
  expect(names).toEqual(["Acme", "Acme"]);
  expect(screen.getAllByRole("link", { name: "Acme" })).toHaveLength(2);
});
