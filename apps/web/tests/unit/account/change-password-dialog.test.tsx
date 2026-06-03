/**
 * Unit test for ChangePasswordDialog a11y contract (audit-cert FE-S4).
 * The form must carry `noValidate` so the custom aria-invalid + role="alert"
 * pattern is the single validation surface (native browser validation would
 * otherwise block submit in Safari/Firefox without announcing the live region).
 * Mirrors the sibling ChangeEmailDialog which already sets noValidate.
 *
 * @priority P2
 * @type Unit
 * @critical-path No
 * @runtime <1s
 */

import { describe, it, expect, vi } from "vitest";
import { render } from "@testing-library/react";

vi.mock("@pareto/db", () => ({ createClient: vi.fn(() => ({ auth: {} })) }));
vi.mock("@pareto/db/errors", () => ({ handleAuthError: vi.fn(() => "error") }));
vi.mock("@/lib/auth/server-actions", () => ({ logAuthEvent: vi.fn() }));
vi.mock("@/components/ui/sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { ChangePasswordDialog } from "@/components/account/change-password-dialog";

describe("ChangePasswordDialog a11y (FE-S4)", () => {
  it("renders the form with noValidate so custom validation is the only surface", () => {
    const { baseElement } = render(
      <ChangePasswordDialog email="user@example.com" open onOpenChange={vi.fn()} />,
    );

    // Dialog renders in a portal under document.body; query the whole tree.
    const form = baseElement.querySelector("form");
    expect(form).not.toBeNull();
    expect(form).toHaveAttribute("novalidate");
  });
});
