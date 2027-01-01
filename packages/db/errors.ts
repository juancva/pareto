export const ERROR_TEXT = {
  unexpected: "Something went wrong. Please try again.",
  network: "Network error. Check your connection and try again.",
  unavailable: "This service is unavailable. Please try again later.",
  rate_limited: "Too many attempts. Please wait a moment and try again.",
  auth_required: "Your session has expired. Please log in again.",
  deactivated: "Your account is deactivated.",
  forbidden: "You don't have permission to perform this action.",
  access_denied: "Access was denied. Please try logging in again.",
  invalid_input: "Invalid input. Please check your entries.",
  not_found: "The requested record was not found.",
  already_exists: "This record already exists.",
  record_in_use: "A related record is missing or still in use.",
  conflict: "This record was changed by someone else. Reload and try again.",
  unsaved_changes: "This page has unsaved changes. Save or discard them first.",

  invalid_credentials:
    "That email and password didn't work. Try again, or reset your password to get in now.",
  wrong_current_password:
    "This password didn't work. It may be wrong, or paused for a while after too many wrong tries.",
  email_not_confirmed: "This email is not confirmed yet. Sign up again with it to get a new code.",
  email_exists: "An account with this email already exists.",
  sign_up_closed: "New accounts are closed. Ask an admin to create yours.",
  terms_changed: "The terms changed while this page was open. Read them before you continue.",
  invalid_email: "Please enter a valid email address.",
  email_rate_limited:
    "An email was sent a moment ago. Please wait about a minute before requesting another.",
  weak_password:
    "Password must be at least 8 characters and include uppercase, lowercase, and a number.",
  same_password: "New password must be different from your current password.",
  oauth_failed: "Authentication failed. Please try logging in again.",
  human_check_failed:
    "We could not check that you are human. Try again. If it keeps failing, reload the page.",
  wrong_code: "That code is wrong or expired. Check it, or send a new one.",
  code_used_up: "Too many wrong tries. This code no longer works, so you need a new one.",
  too_many_codes: "Too many codes were sent to this address. Try again in an hour.",
  link_expired: "This link is invalid or has expired. Please request a new one.",
  link_incomplete: "The link you followed is incomplete. Please request a new one.",

  cannot_modify_admin: "You can't change another admin's account.",
  cannot_modify_self: "Change your own email or password from your account page.",
  cannot_change_own_role: "You can't change your own role. Ask another admin to do it.",
  cannot_deactivate_self: "You can't deactivate your own account.",
  too_many_to_export:
    "Too many users to export at once. Filter by search, role or status, and try again.",
  organization_needs_owner:
    "An organization needs an active owner. Make someone else an owner first, or reactivate the owner it has.",
  invitation_closed: "This invitation no longer works. Ask for a new one.",
  invitation_for_another: "This invitation is for a different email address.",
  already_member: "This person is already a member.",
  too_many_invitations: "Too many invitations were sent. Try again {when}.",
  too_many_to_address: "Too many invitations were sent to this address. Try again {when}.",
  invitation_not_sent:
    "The invitation is saved, but its email did not go out, and any earlier link stopped working. Send it again.",
  has_account: "This person already has an account.",
  already_invited: "This address already has an invitation that still works.",
  too_many_app_invitations: "The app reached its limit of invitations for a day. Try again {when}.",
  too_many_app_invitations_to_address:
    "Too many invitations were sent to this address. Try again {when}.",
  invitation_not_pending:
    "This invitation changed meanwhile: it was answered, withdrawn or sent again. Check it before you go on.",
  confirm_email_first: "Confirm your email address first.",

  legal_page_empty: "Write the text of the page before you publish it.",

  file_type_unsupported: "This file type is not supported.",
  file_empty: "File is empty.",
  file_over_limit: "File must be smaller than {maxMb} MB.",
  file_too_large: "The file is too large. Please use a smaller file.",
  image_invalid: "File is not a valid image. Accepted formats: JPEG, PNG, WebP, GIF.",
  upload_incomplete: "The file did not finish uploading. Please upload it again.",
  upload_timeout: "The upload timed out. Please try again.",
} as const;

export type AppErrorCode = keyof typeof ERROR_TEXT;

export const SESSION_ENDED: ReadonlySet<AppErrorCode> = new Set<AppErrorCode>([
  "auth_required",
  "not_found",
]);

const PROVIDER_CODES: ReadonlyMap<unknown, AppErrorCode> = new Map([
  ["23505", "already_exists"],
  ["23503", "record_in_use"],
  ["42501", "forbidden"],
  ["22023", "invalid_input"],
  ["28000", "auth_required"],
  ["40001", "conflict"],
  ["P0002", "not_found"],
  ["40P01", "conflict"],
  ["55P03", "unavailable"],
  ["57014", "unavailable"],
  ["ACC01", "cannot_modify_self"],
  ["ACC02", "cannot_modify_admin"],
  ["ACC03", "cannot_change_own_role"],
  ["ACC04", "cannot_deactivate_self"],
  ["ORG01", "organization_needs_owner"],
  ["EXP01", "too_many_to_export"],
  ["INV01", "invitation_closed"],
  ["INV02", "invitation_for_another"],
  ["INV03", "already_member"],
  ["INV04", "too_many_invitations"],
  ["INV05", "too_many_to_address"],
  ["INV06", "has_account"],
  ["INV07", "already_invited"],
  ["INV08", "too_many_app_invitations"],
  ["INV09", "too_many_app_invitations_to_address"],
  ["INV10", "invitation_not_pending"],
  ["send_failed", "invitation_not_sent"],
  ["no_confirmed_email", "confirm_email_first"],
  ["PGRST116", "not_found"],
  ["PGRST000", "unavailable"],
  ["PGRST001", "unavailable"],
  ["PGRST002", "unavailable"],
  ["PGRST003", "unavailable"],
  ["PGRST301", "auth_required"],
  ["PGRST303", "auth_required"],

  ["invalid_credentials", "invalid_credentials"],
  ["user_not_found", "invalid_credentials"],
  ["user_banned", "invalid_credentials"],
  ["captcha_failed", "human_check_failed"],
  ["signup_disabled", "sign_up_closed"],
  ["email_not_confirmed", "email_not_confirmed"],
  ["email_exists", "email_exists"],
  ["user_already_exists", "email_exists"],
  ["email_address_invalid", "invalid_email"],
  ["validation_failed", "invalid_input"],
  ["weak_password", "weak_password"],
  ["same_password", "same_password"],
  ["current_password_required", "wrong_current_password"],
  ["current_password_invalid", "wrong_current_password"],
  ["over_request_rate_limit", "rate_limited"],
  ["over_email_send_rate_limit", "email_rate_limited"],
  ["otp_expired", "link_expired"],
  ["flow_state_not_found", "link_expired"],
  ["flow_state_expired", "link_expired"],
  ["session_not_found", "auth_required"],
  ["session_expired", "auth_required"],

  ["403", "forbidden"],
  ["413", "file_too_large"],
  ["forbidden", "forbidden"],
  ["unauthorized", "auth_required"],
  ["not_found", "not_found"],
  ["payload_too_large", "file_too_large"],
  ["invalid_size", "file_too_large"],
  ["invalid_mime", "file_type_unsupported"],
  ["rate_limit_exceeded", "rate_limited"],
  ["signed_url_failed", "unavailable"],
  ["unavailable", "unavailable"],
  ["55000", "upload_incomplete"],
]);

const REFUSED_BY_THE_EMAIL_HOOK: ReadonlyMap<unknown, AppErrorCode> = new Map([
  ["too_many_codes", "too_many_codes"],
]);

const EMPTY_CODE_OF_A_FAILED_FETCH = "";

type ErrorValues = Record<string, string | number>;

interface AppErrorOptions {
  cause?: unknown;
  reference?: string;
  values?: ErrorValues;
}

const textOf = (code: AppErrorCode, values: ErrorValues): string =>
  ERROR_TEXT[code].replace(/\{(\w+)\}/g, (_match, name: string) => String(values[name]));

export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly reference: string | undefined;

  constructor(code: AppErrorCode, { cause, reference, values = {} }: AppErrorOptions = {}) {
    super(textOf(code, values), cause === undefined ? undefined : { cause });
    this.name = "AppError";
    this.code = code;
    this.reference = code === "unexpected" ? (reference ?? createReference()) : undefined;
  }
}

export function isErrorCode(value: string): value is AppErrorCode {
  return Object.hasOwn(ERROR_TEXT, value);
}

export function toAppError(error: unknown): AppError {
  return error instanceof AppError
    ? error
    : new AppError(codeOf(error), {
        cause: error,
        values: valuesOf(error),
      });
}

export function errorText(error: unknown): string {
  if (!(error instanceof AppError)) return textOf(codeOf(error), valuesOf(error));
  return error.reference ? `${error.message} Reference: ${error.reference}` : error.message;
}

export function errorDetail(error: unknown): { message: string; providerCode?: string } {
  const source = error instanceof AppError ? (error.cause ?? error) : error;
  if (typeof source !== "object" || source === null) return { message: String(source) };
  const { message, code }: { message?: unknown; code?: unknown } = source;
  return {
    message: typeof message === "string" ? message : "Error without a message",
    ...(typeof code === "string" && code !== "" ? { providerCode: code } : {}),
  };
}

const counted = (amount: number, unit: string) => `${amount} ${unit}${amount === 1 ? "" : "s"}`;

function timeFromNow(seconds: number): string {
  if (seconds < 60) return `in ${counted(seconds, "second")}`;
  const minutes = Math.ceil(seconds / 60);
  if (minutes < 60) return `in ${counted(minutes, "minute")}`;
  const hours = counted(Math.floor(minutes / 60), "hour");
  const rest = minutes % 60;
  return rest === 0 ? `in ${hours}` : `in ${hours} and ${counted(rest, "minute")}`;
}

function valuesOf(error: unknown): ErrorValues {
  const { retryAfter }: { retryAfter?: unknown } = Object(error);
  const isTime = typeof retryAfter === "number" && retryAfter > 0;
  return { when: isTime ? timeFromNow(retryAfter) : "later" };
}

type ErrorFields = { [field in "name" | "message" | "code" | "status" | "statusCode"]?: unknown };

function codeOf(error: unknown): AppErrorCode {
  if (typeof error !== "object" || error === null) return "unexpected";
  const { name, message, code, status, statusCode }: ErrorFields = error;

  const known =
    PROVIDER_CODES.get(code) ??
    PROVIDER_CODES.get(statusCode) ??
    REFUSED_BY_THE_EMAIL_HOOK.get(message);
  if (known) return known;
  if (code === EMPTY_CODE_OF_A_FAILED_FETCH) return "network";

  switch (name) {
    case "ZodError":
      return "invalid_input";
    case "AuthSessionMissingError":
      return "auth_required";
    case "AuthRetryableFetchError":
      return status === 0 ? "network" : "unavailable";
    case "FunctionsFetchError":
    case "StorageUnknownError":
      return "network";
    default:
      return "unexpected";
  }
}

function createReference(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
}
