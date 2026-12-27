import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";

const { mockInit, mockPathname, mockOptOut } = vi.hoisted(() => ({
  mockInit: vi.fn(),
  mockOptOut: vi.fn(),
  mockPathname: vi.fn(),
}));

vi.mock("next/navigation", () => ({ usePathname: mockPathname }));
vi.mock("posthog-js", () => ({
  default: { init: mockInit, register: vi.fn(), reset: vi.fn(), opt_out_capturing: mockOptOut },
}));
vi.mock("@/lib/observability/environment", () => ({
  getEnvironment: () => "production",
  isObservabilityEnabled: () => true,
}));
import { CONSENT_GRANTED_EVENT, setConsentStatus } from "@/lib/consent";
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
    setConsentStatus("granted");
  });
  afterEach(() => {
    localStorage.clear();
    vi.unstubAllEnvs();
  });

  it("honors revocation during SDK loading and after a later grant", async () => {
    mockPathname.mockReturnValue("/portal");
    render(<PostHogProvider>page</PostHogProvider>);
    setConsentStatus("denied");
    await vi.dynamicImportSettled();
    expect(mockInit).not.toHaveBeenCalled();

    setConsentStatus("granted");
    window.dispatchEvent(new Event(CONSENT_GRANTED_EVENT));
    await waitFor(() => expect(mockInit).toHaveBeenCalledOnce());
    setConsentStatus("denied");
    window.dispatchEvent(
      new StorageEvent("storage", { key: "cookie-consent", newValue: "denied" }),
    );
    expect(mockOptOut).toHaveBeenCalledOnce();
  });

  it("stays off while the address holds a one-time code, and starts on the next page", async () => {
    mockPathname.mockReturnValue("/confirm");
    const { rerender } = render(<PostHogProvider>page</PostHogProvider>);
    await vi.dynamicImportSettled();
    expect(mockInit).not.toHaveBeenCalled();

    mockPathname.mockReturnValue("/portal");
    rerender(<PostHogProvider>page</PostHogProvider>);
    await waitFor(() => expect(mockInit).toHaveBeenCalledOnce());
  });

  it("keeps what a person typed when they accept the cookies", async () => {
    mockPathname.mockReturnValue("/sign-up");
    localStorage.clear();
    render(
      <PostHogProvider>
        <input aria-label="Email" />
      </PostHogProvider>,
    );
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "new@example.com" } });

    setConsentStatus("granted");
    act(() => void window.dispatchEvent(new Event(CONSENT_GRANTED_EVENT)));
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
