import { expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

vi.mock("@repo/db", () => ({ createClient: vi.fn(() => ({ auth: {} })) }));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/components/ui/sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { ChangeEmailDialog } from "@/components/account/change-email-dialog";
import { ChangePasswordDialog } from "@/components/account/change-password-dialog";

it("checks the new email as soon as the person leaves the field", async () => {
  render(<ChangeEmailDialog currentEmail="maria@example.test" onClose={vi.fn()} />);
  const field = screen.getByLabelText("New email address");
  fireEvent.change(field, { target: { value: "maria" } });
  fireEvent.blur(field);
  expect(await screen.findByText("Please enter a valid email")).toBeInTheDocument();
});

it("refuses the current address as the new one before anything is sent", async () => {
  render(<ChangeEmailDialog currentEmail="maria@example.test" onClose={vi.fn()} />);
  const field = screen.getByLabelText("New email address");
  fireEvent.change(field, { target: { value: "Maria@Example.test" } });
  fireEvent.blur(field);
  expect(await screen.findByText(/must be different from your current/)).toBeInTheDocument();
});

it.each([
  ["Weak", "a"],
  ["Medium", "abcdefgh1"],
  ["Strong", `Aa1${"x".repeat(69)}`],
  ["Too long", `Aa1${"x".repeat(70)}`],
  ["Too long", `Aa1${"ñ".repeat(36)}`],
])("calls a new password %s", (strength, password) => {
  render(<ChangePasswordDialog email="maria@example.test" onClose={vi.fn()} />);
  fireEvent.change(screen.getByLabelText("New password"), { target: { value: password } });
  expect(screen.getByRole("progressbar", { name: "Password strength" })).toHaveAttribute(
    "aria-valuetext",
    strength,
  );
});

it("checks the repeated password as soon as the person leaves the field", async () => {
  render(<ChangePasswordDialog email="maria@example.test" onClose={vi.fn()} />);
  const fill = (label: string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  fill("Current password", "OldPass1");
  fill("New password", "Str0ngPass!");
  const field = screen.getByLabelText("Confirm new password");
  fireEvent.change(field, { target: { value: "other" } });
  fireEvent.blur(field);
  expect(await screen.findByText("Passwords do not match")).toBeInTheDocument();
});
