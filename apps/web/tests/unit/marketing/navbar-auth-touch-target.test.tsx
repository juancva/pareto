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
