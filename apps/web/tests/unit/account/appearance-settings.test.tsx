import { expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { AppError, ERROR_TEXT } from "@repo/db/errors";

const { updateTheme } = vi.hoisted(() => ({ updateTheme: vi.fn() }));

vi.mock("next-themes", () => ({ useTheme: () => ({ theme: "dark", setTheme: vi.fn() }) }));
vi.mock("@repo/hooks", () => ({ useUpdateTheme: () => ({ mutate: updateTheme }) }));
vi.mock("@/components/ui/sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
import { AppearanceSettings } from "@/components/account/appearance-settings";
import { toast } from "@/components/ui/sonner";

it("names the theme choice and shows which one is selected without color", () => {
  render(<AppearanceSettings />);
  expect(screen.getByRole("radiogroup", { name: "Theme" })).toBeInTheDocument();
  const selected = screen.getByRole("radio", { name: "Dark" });
  expect(selected).toBeChecked();
  expect(selected).not.toHaveClass("sr-only");
});

it("says why the theme was not saved", () => {
  updateTheme.mockImplementation((_theme, { onError }) => onError(new AppError("forbidden")));
  render(<AppearanceSettings />);
  fireEvent.click(screen.getByRole("radio", { name: "Light" }));
  expect(toast.error).toHaveBeenCalledExactlyOnceWith("Theme applied on this device only", {
    description: ERROR_TEXT.forbidden,
  });
});
