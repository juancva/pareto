import type { CapturedNetworkRequest, CaptureResult } from "posthog-js";
import { EMAIL_RE, JWT_RE } from "@/lib/sanitization/regex";
import { scrubText, scrubUrls, POSTHOG_POLICY, type ScrubPolicy } from "@/lib/sanitization/scrub";

const EVENT_POLICY: ScrubPolicy = { ...POSTHOG_POLICY, valuePatterns: [JWT_RE, EMAIL_RE] };

const PERSONAL_QUERY_PARAMETERS = [
  "code",
  "token",
  "token_hash",
  "access_token",
  "refresh_token",
  "email",
  "next",
  "return-url",
];

const KEY_OF_A_SOURCE_MAP = "chunk_id";

function scrubAddresses(text: string, policy = EVENT_POLICY): string {
  return scrubText(scrubUrls(text, policy), policy);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Object.prototype.toString.call(value) === "[object Object]";
}

function scrubDeep<T>(value: T, policy?: ScrubPolicy): T;
function scrubDeep(value: unknown, policy?: ScrubPolicy): unknown {
  if (typeof value === "string") return scrubAddresses(value, policy);
  if (Array.isArray(value)) return value.map((item) => scrubDeep(item, policy));
  if (!isPlainObject(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      scrubAddresses(key, policy),
      key === KEY_OF_A_SOURCE_MAP ? item : scrubDeep(item, policy),
    ]),
  );
}

export function scrubEvent(event: CaptureResult): CaptureResult {
  const isCompressedRecording = event.event === "$snapshot";
  if (isCompressedRecording) return event;

  const properties = scrubDeep(event.properties);
  return {
    ...event,
    properties: {
      ...properties,
      ...("$exception_list" in properties && {
        $exception_list: scrubDeep(properties.$exception_list, POSTHOG_POLICY),
      }),
    },
    ...(event.$set && { $set: scrubDeep(event.$set) }),
    ...(event.$set_once && { $set_once: scrubDeep(event.$set_once) }),
  };
}

export function scrubRecordedUrl(request: CapturedNetworkRequest): CapturedNetworkRequest {
  return { ...request, name: scrubDeep(request.name) };
}

const ATTRIBUTES_READ_AS_TEXT = ["aria-label", "alt", "title"];

export function hidePersonInAttribute(name: string, value: string): string {
  if (ATTRIBUTES_READ_AS_TEXT.includes(name)) return EVENT_POLICY.redactionToken;
  return name === "href" ? scrubAddresses(value) : scrubText(value, EVENT_POLICY);
}

export const PRIVATE_CAPTURE_OPTIONS = {
  before_send: scrubEvent,
  capture_exceptions: true,
  mask_all_text: true,
  mask_all_element_attributes: true,
  session_recording: {
    maskCapturedNetworkRequestFn: scrubRecordedUrl,
    recordBody: false,
    recordHeaders: false,
    maskTextSelector: "*",
    maskAllInputs: true,
    maskAttributeFn: hidePersonInAttribute,
  },
  mask_personal_data_properties: true,
  custom_personal_data_properties: PERSONAL_QUERY_PARAMETERS,
  disable_capture_url_hashes: true,
};
