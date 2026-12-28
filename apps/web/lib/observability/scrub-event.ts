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
  "returnUrl",
];

function scrubAddresses(text: string): string {
  return scrubText(scrubUrls(text, EVENT_POLICY), EVENT_POLICY);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Object.prototype.toString.call(value) === "[object Object]";
}

function scrubDeep<T>(value: T): T;
function scrubDeep(value: unknown): unknown {
  if (typeof value === "string") return scrubAddresses(value);
  if (Array.isArray(value)) return value.map((item) => scrubDeep(item));
  if (!isPlainObject(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [scrubAddresses(key), scrubDeep(item)]),
  );
}

function scrubExceptionMessages(exceptions: unknown): unknown {
  if (!Array.isArray(exceptions)) return exceptions;
  return exceptions.map((exception: unknown) =>
    isPlainObject(exception) && typeof exception.value === "string"
      ? { ...exception, value: scrubText(exception.value, POSTHOG_POLICY) }
      : exception,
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
        $exception_list: scrubExceptionMessages(properties.$exception_list),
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
