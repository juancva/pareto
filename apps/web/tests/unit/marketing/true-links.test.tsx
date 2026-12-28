import { expect, it } from "vitest";
import { render, screen } from "@testing-library/react";

import Home from "@/app/(marketing)/page";

it("sends nobody who looks for documentation to the legal pages", () => {
  render(<Home />);
  const legalLinks = screen
    .getAllByRole("link")
    .filter((link) => link.getAttribute("href")?.startsWith("/legal/"));
  expect(legalLinks).toEqual([]);
});
