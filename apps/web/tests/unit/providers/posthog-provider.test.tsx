import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";

const { mockInit, mockPathname, mockConsentStatus } = vi.hoisted(() => ({
  mockInit: vi.fn(),
  mockConsentStatus: vi.fn(),
  mockPathname: vi.fn(),
}));

vi.mock("next/navigation", () => ({ usePathname: mockPathname }));
vi.mock("posthog-js", () => ({ default: { init: mockInit, register: vi.fn() } }));
vi.mock("@/lib/observability/environment", () => ({
  getEnvironment: () => "production",
  isObservabilityEnabled: () => true,
}));
vi.mock("@/lib/consent", () => ({
  CONSENT_GRANTED_EVENT: "consent-granted",
  getConsentStatus: mockConsentStatus,
  subscribeToConsentChanges: () => () => {},
}));

import { PostHogProvider } from "@/components/providers/posthog-provider";
import {
  hidePersonInAttribute,
  scrubEvent,
  scrubRecordedUrl,
} from "@/lib/observability/scrub-event";

describe("PostHogProvider", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "phc_test");
    mockConsentStatus.mockReturnValue("granted");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("stays off while the address holds a one-time code, and starts on the next page", async () => {
    mockPathname.mockReturnValue("/confirm");
    const { rerender } = render(<PostHogProvider>page</PostHogProvider>);
    expect(mockInit).not.toHaveBeenCalled();

    mockPathname.mockReturnValue("/portal");
    rerender(<PostHogProvider>page</PostHogProvider>);
    await waitFor(() => expect(mockInit).toHaveBeenCalledOnce());
  });

  it("keeps what a person typed when they accept the cookies", async () => {
    mockPathname.mockReturnValue("/sign-up");
    mockConsentStatus.mockReturnValue("pending");
    render(
      <PostHogProvider>
        <input aria-label="Email" />
      </PostHogProvider>,
    );
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "new@example.com" } });

    mockConsentStatus.mockReturnValue("granted");
    act(() => void window.dispatchEvent(new Event("consent-granted")));
    await waitFor(() => expect(mockInit).toHaveBeenCalledOnce());
    expect(screen.getByLabelText("Email")).toHaveValue("new@example.com");
  });

  it("cleans every address before PostHog receives it", async () => {
    mockPathname.mockReturnValue("/portal");
    render(<PostHogProvider>page</PostHogProvider>);

    await waitFor(() => expect(mockInit).toHaveBeenCalledOnce());
    const [, options] = mockInit.mock.lastCall!;
    expect(options).toMatchObject({
      before_send: scrubEvent,
      session_recording: { maskCapturedNetworkRequestFn: scrubRecordedUrl },
      mask_personal_data_properties: true,
      disable_capture_url_hashes: true,
    });
    expect(options.custom_personal_data_properties).toEqual(
      expect.arrayContaining(["code", "token_hash", "access_token", "email"]),
    );
  });

  it("never records network bodies or headers, whatever the PostHog project asks for", async () => {
    mockPathname.mockReturnValue("/portal");
    render(<PostHogProvider>page</PostHogProvider>);

    await waitFor(() => expect(mockInit).toHaveBeenCalledOnce());
    const [, options] = mockInit.mock.lastCall!;
    expect(options.session_recording).toMatchObject({ recordBody: false, recordHeaders: false });
  });

  it("hides every text and input of the screen in a replay", async () => {
    mockPathname.mockReturnValue("/portal");
    render(<PostHogProvider>page</PostHogProvider>);

    await waitFor(() => expect(mockInit).toHaveBeenCalledOnce());
    const [, options] = mockInit.mock.lastCall!;
    expect(options.session_recording).toMatchObject({
      maskTextSelector: "*",
      maskAllInputs: true,
      maskAttributeFn: hidePersonInAttribute,
    });
  });
});
