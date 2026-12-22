import { describe, it, expect, vi } from "vitest";
import { render } from "@testing-library/react";

vi.mock("@repo/db", () => ({ createClient: vi.fn(() => ({ auth: {} })) }));
vi.mock("@repo/db/errors", () => ({ handleAuthError: vi.fn(() => "error") }));
vi.mock("@/lib/auth/server-actions", () => ({ logAuthEvent: vi.fn() }));
vi.mock("@/components/ui/sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { ChangePasswordDialog } from "@/components/account/change-password-dialog";

describe("ChangePasswordDialog a11y (FE-S4)", () => {
  it("renders the form with noValidate so custom validation is the only surface", () => {
    const { baseElement } = render(
      <ChangePasswordDialog email="user@example.com" open onOpenChange={vi.fn()} />,
    );

    const form = baseElement.querySelector("form");
    expect(form).not.toBeNull();
    expect(form).toHaveAttribute("novalidate");
  });
});
