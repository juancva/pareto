import { afterEach, expect, it } from "vitest";
import posthog, { type CaptureResult } from "posthog-js";
import { PRIVATE_CAPTURE_OPTIONS } from "@/lib/observability/scrub-event";

afterEach(() => document.body.replaceChildren());

it("sends where a click happened, without the text or the attributes of what was clicked", () => {
  const sent: (CaptureResult | null)[] = [];
  const holdInTest = (event: CaptureResult | null) => {
    sent.push(event);
    return null;
  };
  posthog.init("phc_test", {
    ...PRIVATE_CAPTURE_OPTIONS,
    before_send: [PRIVATE_CAPTURE_OPTIONS.before_send, holdInTest],
    defaults: "2026-01-30",
    advanced_disable_flags: true,
    disable_external_dependency_loading: true,
    disable_session_recording: true,
    capture_pageview: false,
    opt_out_useragent_filter: true,
  });

  document.body.innerHTML = `
    <section title="Maria Lopez">
      <a href="https://social.example/maria" aria-label="Maria Lopez" class="maria">
        <span>Maria Lopez</span>
      </a>
    </section>`;
  document.querySelector("span")!.click();

  const click = sent.find((event) => event?.event === "$autocapture");
  expect(click?.properties.$elements_chain).toContain("span:nth-child");
  expect(JSON.stringify(sent)).not.toMatch(/maria|lopez/i);
});
