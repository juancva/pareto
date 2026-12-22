import { expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("@repo/db", () => ({ createClient: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams("reason=deactivated"),
}));
vi.mock("@/lib/observability", () => ({ reportError: vi.fn() }));
vi.mock("@/lib/auth/server-actions", () => ({ logAuthEvent: vi.fn() }));
vi.mock("@/components/auth/oauth-buttons", () => ({ OAuthButtons: () => null }));

import { LoginForm } from "@/components/auth/login-form";

it("closes the session of a deactivated account before it asks for a different one", () => {
  render(<LoginForm />);
  expect(screen.getByRole("link", { name: "Sign in with a different account" })).toHaveAttribute(
    "href",
    "/logout",
  );
});
