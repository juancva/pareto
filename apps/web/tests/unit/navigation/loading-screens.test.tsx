import { expect, it } from "vitest";
import { render, screen } from "@testing-library/react";

import AppLoading from "@/app/(app)/loading";

it("tells a screen reader that the page is loading", () => {
  render(<AppLoading />);
  expect(screen.getByRole("status")).toHaveTextContent("Loading page");
});
