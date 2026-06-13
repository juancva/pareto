/**
 * Unit test for Navbar auth buttons touch-target (audit-cert FE-S8).
 * Desktop auth buttons used size="sm" (h-8, 32px), below the 44px minimum.
 * They must carry min-h-11 so the tappable target meets WCAG on touch.
 *
 * @priority P2
 * @type Unit
 * @critical-path No
 * @runtime <1s
 */

import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("@/lib/hooks/use-scrolled", () => ({ useScrolled: () => false }));

import { Navbar } from "@/components/marketing/navbar";

describe("Navbar auth buttons touch-target (FE-S8)", () => {
  it("login and sign-up buttons meet the 44px minimum (min-h-11)", () => {
    render(<Navbar />);

    const login = screen.getByRole("link", { name: /login/i });
    const signup = screen.getByRole("link", { name: /sign up/i });

    expect(login.className).toContain("min-h-11");
    expect(signup.className).toContain("min-h-11");
  });
});
