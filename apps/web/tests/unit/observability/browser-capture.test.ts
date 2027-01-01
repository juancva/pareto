import { afterEach, beforeEach, expect, it, vi } from "vitest";
import posthog, { type CaptureResult } from "posthog-js";

vi.mock("@/lib/observability/environment", () => ({
  getEnvironment: () => "production",
  isObservabilityEnabled: () => true,
}));

import { setConsentStatus } from "@/lib/consent";
import { loadConsentedPostHog } from "@/lib/observability";

const PERSON_ID = "0198c1f2-5a5b-4c3d-9e4f-123456789abc";
const handlersOfTheTestRunner = { error: window.onerror, rejection: window.onunhandledrejection };
const sent: CaptureResult[] = [];

beforeEach(() => {
  sent.length = 0;
  window.onerror = null;
  window.onunhandledrejection = null;
  vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "phc_test");
  setConsentStatus("granted");

  const init = posthog.init.bind(posthog);
  vi.spyOn(posthog, "init").mockImplementation((key, options, name) => {
    const scrub = options?.before_send;
    const steps = Array.isArray(scrub) ? scrub : scrub ? [scrub] : [];
    return init(
      key,
      {
        ...options,
        advanced_disable_flags: true,
        disable_external_dependency_loading: true,
        disable_session_recording: true,
        capture_pageview: false,
        opt_out_useragent_filter: true,
        internal_or_test_user_hostname: null,
        before_send: [
          ...steps,
          (event) => {
            if (event) sent.push(event);
            return null;
          },
        ],
      },
      name,
    );
  });
});

afterEach(() => {
  posthog.set_config({ capture_exceptions: false });
  window.onerror = handlersOfTheTestRunner.error;
  window.onunhandledrejection = handlersOfTheTestRunner.rejection;
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  localStorage.clear();
});

it("reports an uncaught error of the browser, without the personal data of its message", async () => {
  await loadConsentedPostHog();
  const error = new Error(
    `Cannot open maria@example.test (${PERSON_ID}) at https://app.example.com/invite?code=secret`,
  );
  window.onerror?.(error.message, "app.js", 1, 1, error);

  const exception = sent.find(({ event }) => event === "$exception");
  expect(exception?.properties.$exception_list[0].value).toMatch(/^Cannot open \[redacted\]/);
  expect(JSON.stringify(exception)).not.toMatch(/maria|secret/);
  expect(JSON.stringify(exception)).not.toContain(PERSON_ID);
});

it("sends where a click happened, without the text or the attributes of what was clicked", async () => {
  await loadConsentedPostHog();
  document.body.innerHTML = `
    <section title="Maria Lopez">
      <a href="https://social.example/maria" aria-label="Maria Lopez" class="maria">
        <span>Maria Lopez</span>
      </a>
    </section>`;
  document.querySelector("span")!.click();
  document.body.replaceChildren();

  const click = sent.find(({ event }) => event === "$autocapture");
  expect(click?.properties.$elements_chain).toContain("span:nth-child");
  expect(JSON.stringify(sent)).not.toMatch(/maria|lopez/i);
});
