/**
 * Unit test for AuthSplitLayout logo link accessible name (audit-cert WQ2).
 * WCAG 2.5.3 (Label in Name): the accessible name must contain the visible
 * text. The link previously set aria-label="Go to homepage" while showing the
 * visible brand "Pareto" — a mismatch. Removing the aria-label lets the visible
 * brand text compute the accessible name.
 *
 * @priority P2
 * @type Unit
 * @critical-path No
 * @runtime <1s
 */

import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("@/lib/settings/get-public-app-settings", () => ({
  getPublicAppSettings: vi.fn(async () => ({ appName: "Pareto" })),
}));
vi.mock("@/components/pareto-logo", () => ({ ParetoLogo: () => <svg aria-hidden="true" /> }));

import { AuthSplitLayout } from "@/components/auth/auth-split-layout";

describe("AuthSplitLayout logo link (WQ2 / WCAG 2.5.3)", () => {
  it("logo links expose the visible brand text as their accessible name (no aria-label mismatch)", async () => {
    // Async Server Component: resolve to its element tree, then render.
    const ui = await AuthSplitLayout({ children: <div>form</div> });
    render(ui);

    const homeLinks = screen.getAllByRole("link", { name: /pareto/i });
    expect(homeLinks.length).toBeGreaterThan(0);
    // None should keep the mismatched "Go to homepage" accessible name.
    expect(screen.queryByRole("link", { name: /go to homepage/i })).toBeNull();
  });
});
