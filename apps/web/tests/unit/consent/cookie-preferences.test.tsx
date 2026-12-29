import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const { init, optOut } = vi.hoisted(() => ({ init: vi.fn(), optOut: vi.fn() }));

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));
vi.mock("posthog-js", () => ({
  default: {
    get __loaded() {
      return init.mock.calls.length > 0;
    },
    init,
    register: vi.fn(),
    reset: vi.fn(),
    opt_out_capturing: optOut,
    opt_in_capturing: vi.fn(),
    has_opted_out_capturing: () => false,
  },
}));
vi.mock("@/lib/observability/environment", () => ({
  getEnvironment: () => "production",
  isObservabilityEnabled: () => true,
}));

import { CookieConsentBanner } from "@/components/cookie-consent-banner";
import { Footer } from "@/components/marketing/footer";
import { PostHogProvider } from "@/components/providers/posthog-provider";
import { getConsentStatus } from "@/lib/consent";

const choice = () => screen.queryByRole("region", { name: "Cookie consent" });
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "phc_test");
  render(
    <PostHogProvider>
      <Footer appName="Acme" />
      <CookieConsentBanner />
    </PostHogProvider>,
  );
});
afterEach(() => vi.unstubAllEnvs());

it("lets a person who accepted withdraw from the footer, and stops PostHog at once", async () => {
  press("Accept");
  expect(choice()).toBeNull();
  await waitFor(() => expect(init).toHaveBeenCalledOnce());

  const opener = screen.getByRole("button", { name: "Cookie preferences" });
  opener.focus();
  fireEvent.click(opener);
  expect(choice()).toHaveFocus();
  expect(getConsentStatus()).toBe("granted");

  press("Decline");
  expect(optOut).toHaveBeenCalledOnce();
  expect(getConsentStatus()).toBe("denied");
  expect(choice()).toBeNull();
  expect(opener).toHaveFocus();
});

it("lets a person who declined accept later", async () => {
  press("Decline");
  press("Cookie preferences");
  press("Accept");
  await waitFor(() => expect(init).toHaveBeenCalledOnce());
});

it("asks nothing and offers no preferences in a project without PostHog", () => {
  cleanup();
  vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "");
  render(
    <>
      <Footer appName="Acme" />
      <CookieConsentBanner />
    </>,
  );
  expect(choice()).toBeNull();
  expect(screen.queryByRole("button", { name: "Cookie preferences" })).toBeNull();
});
