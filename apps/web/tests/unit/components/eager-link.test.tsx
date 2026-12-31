import { expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

vi.mock("next/link", () => ({
  default: ({ prefetch, ...props }: { prefetch: boolean | null }) => (
    <a data-prefetch={String(prefetch)} {...props} />
  ),
}));

import { EagerLink } from "@/components/eager-link";

it.each([
  ["the pointer", fireEvent.pointerEnter],
  ["the focus", fireEvent.focus],
])("loads the whole page once %s reaches it", (_name, reach) => {
  render(<EagerLink href="/users">Users</EagerLink>);
  const link = screen.getByRole("link");
  expect(link).toHaveAttribute("data-prefetch", "null");
  reach(link);
  expect(link).toHaveAttribute("data-prefetch", "true");
});
