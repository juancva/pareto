import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";

const { mockInit, mockPathname, mockOptOut, mockOptIn, mockCaptureException, optedOut } =
  vi.hoisted(() => ({
    mockInit: vi.fn(),
    mockCaptureException: vi.fn(),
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
    captureException: mockCaptureException,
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
import { setConsentStatus, type ConsentStatus } from "@/lib/consent";
import { reportError } from "@/lib/observability";
import { PostHogProvider } from "@/components/providers/posthog-provider";
import {
  hidePersonInAttribute,
  scrubEvent,
  scrubRecordedUrl,
} from "@/lib/observability/scrub-event";

function answerInAnotherTab(status: ConsentStatus) {
  localStorage.setItem("cookie-consent", status);
  window.dispatchEvent(new StorageEvent("storage", { key: "cookie-consent", newValue: status }));
}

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
    answerInAnotherTab("denied");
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
    await waitFor(() => expect(mockInit).toHaveBeenCalledOnce());
    answerInAnotherTab("denied");
    expect(mockOptOut).toHaveBeenCalledOnce();

    answerInAnotherTab("granted");
    await waitFor(() => expect(mockOptIn).toHaveBeenCalledOnce());
  });

  describe("when the browser cannot save the choice", () => {
    const blockStorage = () =>
      vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
        throw new Error("QuotaExceededError");
      });
    beforeEach(() => mockPathname.mockReturnValue("/portal"));

    it("stops at once on a refusal, and a later error does not start it again", async () => {
      render(<PostHogProvider>page</PostHogProvider>);
      await waitFor(() => expect(mockInit).toHaveBeenCalledOnce());
      const storage = blockStorage();
      setConsentStatus("denied");
      expect(mockOptOut).toHaveBeenCalledOnce();

      await reportError(new Error("after the refusal"));
      expect(mockOptIn).not.toHaveBeenCalled();
      expect(mockCaptureException).not.toHaveBeenCalled();
      storage.mockRestore();
    });

    it("does not start on a grant", async () => {
      localStorage.clear();
      render(<PostHogProvider>page</PostHogProvider>);
      const storage = blockStorage();
      setConsentStatus("granted");
      await vi.dynamicImportSettled();
      expect(mockInit).not.toHaveBeenCalled();
      storage.mockRestore();
    });
  });

  it("resumes after a new grant when the SDK kept the previous opt-out across reloads", async () => {
    mockPathname.mockReturnValue("/portal");
    optedOut.mockReturnValue(true);
    localStorage.clear();
    render(<PostHogProvider>page</PostHogProvider>);
    await vi.dynamicImportSettled();
    expect(mockOptIn).not.toHaveBeenCalled();
    setConsentStatus("granted");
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

    act(() => setConsentStatus("granted"));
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
