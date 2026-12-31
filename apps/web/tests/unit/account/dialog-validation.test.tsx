import { expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

vi.mock("@repo/db", () => ({ createClient: vi.fn(() => ({ auth: {} })) }));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/components/ui/sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { ChangeEmailDialog } from "@/components/account/change-email-dialog";

it("refuses the current address as the new one before anything is sent", async () => {
  render(<ChangeEmailDialog currentEmail="maria@example.test" onClose={vi.fn()} />);
  const field = screen.getByLabelText("New email address");
  fireEvent.change(field, { target: { value: "Maria@Example.test" } });
  fireEvent.blur(field);
  expect(await screen.findByText(/must be different from your current/)).toBeInTheDocument();
});
