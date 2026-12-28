import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";

const { mockInit, mockPathname, mockOptOut, mockOptIn, optedOut } = vi.hoisted(() => ({
  mockInit: vi.fn(),
  mockOptOut: vi.fn(),
  mockOptIn: vi.fn(),
  optedOut: vi.fn(),
  mockPathname: vi.fn(),
}));

vi.mock("next/navigation", () => ({ usePathname: mockPathname }));
vi.mock("posthog-js", () => ({
  default: {
    get __loaded() {
      return mockInit.mock.calls.length > 0;
    },
    init: mockInit,
    captureException: vi.fn(),
    register: vi.fn(),
    reset: vi.fn(),
    opt_out_capturing: mockOptOut,
    opt_in_capturing: mockOptIn,
    has_opted_out_capturing: optedOut,
  },
}));
vi.mock("@/lib/observability/environment", () => ({
  getEnvironment: () => "production",
  isObservabilityEnabled: () => true,
}));
import { CONSENT_GRANTED_EVENT, setConsentStatus } from "@/lib/consent";
import { reportError } from "@/lib/observability";
import { PostHogProvider } from "@/components/providers/posthog-provider";
import {
  hidePersonInAttribute,
  scrubEvent,
  scrubRecordedUrl,
} from "@/lib/observability/scrub-event";

describe("PostHogProvider", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    optedOut.mockReturnValue(false);
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "phc_test");
    setConsentStatus("granted");
  });
  afterEach(() => {
    localStorage.clear();
    vi.unstubAllEnvs();
  });

  it("revokes a client that reported an error before the provider mounted", async () => {
    await reportError(new Error("first render"));
    expect(mockInit).toHaveBeenCalledOnce();
    mockPathname.mockReturnValue("/portal");
    render(<PostHogProvider>page</PostHogProvider>);
    setConsentStatus("denied");
    window.dispatchEvent(
      new StorageEvent("storage", { key: "cookie-consent", newValue: "denied" }),
    );
    await vi.dynamicImportSettled();
    expect(mockOptOut).toHaveBeenCalledOnce();
  });

  it("honors withdrawal during loading and resumes when another tab grants consent again", async () => {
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

    setConsentStatus("granted");
    window.dispatchEvent(
      new StorageEvent("storage", { key: "cookie-consent", newValue: "granted" }),
    );
    await waitFor(() => expect(mockOptIn).toHaveBeenCalledOnce());
  });

  it("resumes after a new grant when the SDK kept the previous opt-out across reloads", async () => {
    mockPathname.mockReturnValue("/portal");
    optedOut.mockReturnValue(true);
    localStorage.clear();
    render(<PostHogProvider>page</PostHogProvider>);
    await vi.dynamicImportSettled();
    expect(mockOptIn).not.toHaveBeenCalled();
    setConsentStatus("granted");
    window.dispatchEvent(new Event(CONSENT_GRANTED_EVENT));
    await waitFor(() => expect(mockOptIn).toHaveBeenCalledOnce());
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
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "new@example.test" } });

    setConsentStatus("granted");
    act(() => void window.dispatchEvent(new Event(CONSENT_GRANTED_EVENT)));
    await waitFor(() => expect(mockInit).toHaveBeenCalledOnce());
    expect(screen.getByLabelText("Email")).toHaveValue("new@example.test");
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
