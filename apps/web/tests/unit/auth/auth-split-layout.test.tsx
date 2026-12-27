import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("@/lib/settings/get-public-app-settings", () => ({
  getPublicAppSettings: vi.fn(async () => ({ appName: "Pareto" })),
}));
vi.mock("@/components/pareto-logo", () => ({ ParetoLogo: () => <svg aria-hidden="true" /> }));

import { AuthSplitLayout } from "@/components/auth/auth-split-layout";

describe("AuthSplitLayout logo link (WQ2 / WCAG 2.5.3)", () => {
  it("logo links expose the visible brand text as their accessible name (no aria-label mismatch)", async () => {
    const ui = await AuthSplitLayout({ children: <div>form</div> });
    render(ui);

    const homeLinks = screen.getAllByRole("link", { name: /pareto/i });
    expect(homeLinks.length).toBeGreaterThan(0);
    expect(screen.queryByRole("link", { name: /go to homepage/i })).toBeNull();
  });
});
