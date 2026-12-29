// @vitest-environment node

import { describe, expect, it } from "vitest";
import type { CaptureResult } from "posthog-js";
import {
  hidePersonInAttribute,
  scrubEvent,
  scrubRecordedUrl,
} from "@/lib/observability/scrub-event";

const JWT = ["eyJhbGciOiJIUzI1NiJ9", "eyJzdWIiOiIxMjM0In0", "c2lnbmF0dXJl"].join(".");
const SESSION_ID = "0198c1f2-5a5b-7c3d-9e4f-123456789abc";

function send(event: Partial<CaptureResult>): CaptureResult {
  return scrubEvent({ uuid: SESSION_ID, event: "$pageview", properties: {}, ...event });
}

describe("an event on its way to PostHog", () => {
  it("loses the query and the fragment of every address, and keeps the page", () => {
    const { properties } = send({
      properties: {
        $current_url: "https://app.example.com/callback?code=secret-code&email=maria@example.test",
        $referrer: "https://app.example.com/update-password#access_token=secret-token",
        $pathname: "/invite/maria@example.test",
        $elements: [{ attr__href: "https://app.example.com/confirm?token_hash=secret-hash" }],
        $elements_chain: 'a:attr__href="/confirm?token_hash=secret-hash"nth-child="1"',
      },
    });

    expect(JSON.stringify(properties)).not.toMatch(/secret|maria/);
    expect(properties.$current_url).toContain("https://app.example.com/callback");
    expect(properties.$elements_chain).toContain('nth-child="1"');
  });

  it("cleans what it stores about the person", () => {
    const { $set, $set_once } = send({
      $set: { $current_url: "https://app.example.com/login?email=maria@example.test" },
      $set_once: { $initial_current_url: `https://app.example.com/?next=${JWT}` },
    });
    expect(JSON.stringify([$set, $set_once])).not.toMatch(/maria|eyJ/);
  });

  it("cleans an address used as a key, as heatmaps do", () => {
    const { properties } = send({
      properties: {
        $heatmap_data: { "https://app.example.com/login?email=maria@example.test": [] },
      },
    });
    expect(JSON.stringify(properties)).not.toContain("maria");
  });

  it("keeps what PostHog needs to accept and join the event", () => {
    const timestamp = new Date();
    const properties = { token: "phc_project", distinct_id: SESSION_ID, $session_id: SESSION_ID };
    const sent = send({ properties: { ...properties, at: timestamp }, timestamp });
    expect(sent).toEqual({
      uuid: SESSION_ID,
      event: "$pageview",
      properties: { ...properties, at: timestamp },
      timestamp,
    });
  });

  it("cleans every field of an exception, and keeps the id that finds its source map", () => {
    const frame = {
      filename: "https://app.example.com/portal/o/org_7YWHMfk9JZe1LMQ5",
      function: `open ${SESSION_ID}`,
      chunk_id: SESSION_ID,
      lineno: 7,
    };
    const { properties } = send({
      properties: {
        $session_id: SESSION_ID,
        $exception_list: [
          {
            type: "Error",
            value: `No ${SESSION_ID}`,
            stacktrace: { type: "raw", frames: [frame] },
          },
        ],
      },
    });
    expect(properties).toEqual({
      $session_id: SESSION_ID,
      $exception_list: [
        {
          type: "Error",
          value: "No [redacted]",
          stacktrace: {
            type: "raw",
            frames: [
              {
                filename: "https://app.example.com/portal/o/[redacted]",
                function: "open [redacted]",
                chunk_id: SESSION_ID,
                lineno: 7,
              },
            ],
          },
        },
      ],
    });
  });

  it("passes a compressed session recording untouched", () => {
    const snapshot = { $snapshot_data: ["/a?b"] };
    expect(send({ event: "$snapshot", properties: snapshot }).properties).toBe(snapshot);
  });
});

it("strips the addresses that a session recording captures", () => {
  const request = {
    name: "https://api.example.com/users?email=maria@example.test",
    entryType: "resource",
    startTime: 0,
    duration: 1,
  };
  expect(scrubRecordedUrl(request).name).not.toContain("maria");
});

it.each([
  ["aria-label", "Avatar for Maria"],
  ["alt", "Avatar for Maria"],
  ["title", "Maria"],
  ["href", "mailto:maria@example.test"],
  ["href", "/sign-up?email=maria%40example.test"],
])("hides the person that a recorded %s names", (name, value) => {
  expect(hidePersonInAttribute(name, value)).not.toMatch(/maria/i);
});

it("keeps the attributes that draw the page", () => {
  expect(hidePersonInAttribute("class", "text-sm flex")).toBe("text-sm flex");
});
