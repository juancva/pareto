import { expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("next-themes", () => ({ useTheme: () => ({ theme: "dark", setTheme: vi.fn() }) }));
vi.mock("@repo/hooks", () => ({ useUpdateTheme: () => ({ mutate: vi.fn() }) }));
vi.mock("@/components/ui/sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);

import { AppearanceSettings } from "@/components/account/appearance-settings";

it("names the theme choice and shows which one is selected without color", () => {
  render(<AppearanceSettings />);
  expect(screen.getByRole("radiogroup", { name: "Theme" })).toBeInTheDocument();
  const selected = screen.getByRole("radio", { name: "Dark" });
  expect(selected).toBeChecked();
  expect(selected).not.toHaveClass("sr-only");
});
