import { expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";

vi.mock("@/lib/hooks/use-scrolled", () => ({ useScrolled: () => false }));

import { Navbar } from "@/components/marketing/navbar";

const MENU = [
  { title: "Pricing", url: "/pricing" },
  { title: "Docs", url: "https://example.com/docs" },
  { title: "Product", url: "#", items: [{ title: "Auth", url: "/auth", description: "Sign in" }] },
];

const openMobileMenu = () => {
  fireEvent.click(screen.getByRole("button", { name: "Open navigation menu" }));
  return screen.getByRole("dialog");
};

it("offers the same pages and the same sign-in actions in the mobile menu", () => {
  render(<Navbar menu={MENU} authActions={<button>My account</button>} />);
  const desktop = screen.getByRole("navigation", { name: "Main navigation" });
  expect(within(desktop).getByRole("link", { name: "Pricing" })).toHaveAttribute(
    "href",
    "/pricing",
  );
  expect(within(desktop).getByRole("button", { name: "My account" })).toBeInTheDocument();

  const sheet = openMobileMenu();
  expect(within(sheet).getByRole("link", { name: "Docs" })).toHaveAttribute(
    "href",
    "https://example.com/docs",
  );
  expect(within(sheet).getByRole("button", { name: "My account" })).toBeInTheDocument();
  fireEvent.click(within(sheet).getByRole("button", { name: "Product" }));
  expect(within(sheet).getByRole("link", { name: /Auth/ })).toHaveAttribute("href", "/auth");
});

it("closes the mobile menu when a page is chosen", () => {
  render(<Navbar menu={[{ title: "Pricing", url: "#pricing" }]} />);
  fireEvent.click(within(openMobileMenu()).getByRole("link", { name: "Pricing" }));
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("has no mobile menu when there are no pages", () => {
  render(<Navbar />);
  expect(screen.queryByRole("button", { name: "Open navigation menu" })).toBeNull();
});
