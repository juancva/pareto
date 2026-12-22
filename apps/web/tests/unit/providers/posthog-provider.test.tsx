import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render } from "@testing-library/react";

const { mockInit, mockPathname } = vi.hoisted(() => ({
  mockInit: vi.fn(),
  mockPathname: vi.fn(),
}));

vi.mock("next/navigation", () => ({ usePathname: mockPathname }));
vi.mock("posthog-js", () => ({ default: { init: mockInit, register: vi.fn() } }));
vi.mock("@posthog/react", () => ({
  PostHogProvider: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock("@/lib/observability/environment", () => ({
  getEnvironment: () => "production",
  isObservabilityEnabled: () => true,
}));
vi.mock("@/lib/consent", () => ({
  CONSENT_GRANTED_EVENT: "consent-granted",
  getConsentStatus: () => "granted",
  subscribeToConsentChanges: () => () => {},
}));

import { PostHogProvider } from "@/components/providers/posthog-provider";

describe("PostHogProvider", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "phc_test");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("stays off while the address holds a one-time code, and starts on the next page", () => {
    mockPathname.mockReturnValue("/confirm");
    const { rerender } = render(<PostHogProvider>page</PostHogProvider>);
    expect(mockInit).not.toHaveBeenCalled();

    mockPathname.mockReturnValue("/portal/dashboard");
    rerender(<PostHogProvider>page</PostHogProvider>);
    expect(mockInit).toHaveBeenCalledOnce();
  });
});
