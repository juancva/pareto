import { existsSync } from "node:fs";
import { expect, it } from "vitest";
import { render, screen } from "@testing-library/react";

import AppLoading from "@/app/(app)/loading";

const SEGMENTS_THAT_CHANGE_PAGE = [
  "",
  "admin/",
  "portal/",
  "portal/o/",
  "portal/o/[organizationId]/",
];

it.each(SEGMENTS_THAT_CHANGE_PAGE)("shows a skeleton while a page under (app)/%s loads", (path) => {
  expect(existsSync(`app/(app)/${path}loading.tsx`)).toBe(true);
});

it("tells a screen reader that the page is loading", () => {
  render(<AppLoading />);
  expect(screen.getByRole("status")).toHaveTextContent("Loading page");
});
