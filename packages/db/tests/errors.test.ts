import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { AuthApiError, AuthRetryableFetchError, FunctionsFetchError } from "@supabase/supabase-js";
import { AppError, ERROR_TEXT, errorDetail, errorText, toAppError } from "../errors";

const RAW = 'column "users.password_hash" does not exist <script>secret_AAA</script>';

function rejectedWith(code: string) {
  return { code, message: RAW, details: RAW, hint: RAW, name: "PostgrestError" };
}

function zodError() {
  return Object.assign(new Error(RAW), { name: "ZodError", issues: [{ message: RAW }] });
}

describe("every code has a text", () => {
  it.each(Object.entries(ERROR_TEXT))("%s reads as a sentence", (_code, text) => {
    expect(text).toMatch(/^[A-Z].*\.$/);
  });

  it("fills in the value that a text needs", () => {
    const error = new AppError("file_over_limit", { values: { maxMb: 5 } });
    expect(errorText(error)).toBe("File must be smaller than 5 MB.");
  });
});

describe("an unknown error never shows raw text", () => {
  it.each([
    ["an Error", new Error(RAW)],
    ["a Postgres error with an unmapped code", rejectedWith("XX000")],
    ["an undefined function, which is our own bug", rejectedWith("42883")],
    ["an Auth error with a new code", new AuthApiError(RAW, 422, "some_new_code")],
    ["a string", RAW],
    ["a code that is also an object method", rejectedWith("toString")],
    ["null", null],
    ["undefined", undefined],
  ])("%s", (_what, raw) => {
    expect(errorText(raw)).toBe(ERROR_TEXT.unexpected);
    const failure = toAppError(raw);
    expect(failure.code).toBe("unexpected");
    expect(failure.message).toBe(ERROR_TEXT.unexpected);
  });

  it.each([
    ["a mapped Postgres error", rejectedWith("23505")],
    ["a validation error", zodError()],
  ])("%s shows only the text of its code", (_what, raw) => {
    expect(Object.values(ERROR_TEXT)).toContain(errorText(raw));
  });
});

describe("one stable code per failure", () => {
  it.each([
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
    ["PGRST116", "not_found"],
    ["PGRST301", "auth_required"],
    ["PGRST000", "unavailable"],
  ])("database %s is %s", (code, expected) => {
    expect(toAppError(rejectedWith(code)).code).toBe(expected);
  });

  it("maps every code that the migrations raise, except the one that only the email hook reads", () => {
    const folder = join(import.meta.dirname, "../../../supabase/migrations");
    const sql = readdirSync(folder).map((file) => readFileSync(join(folder, file), "utf8"));
    const raised = sql.join().matchAll(/'([A-Z]{3}\d{2})'|ERRCODE = '(\w{5})'/g);
    const codes = new Set([...raised].map(([, own, standard]) => own ?? standard ?? ""));
    expect(codes.size).toBeGreaterThan(20);

    const unknown = [...codes].filter(
      (code) => toAppError(rejectedWith(code)).code === "unexpected",
    );
    expect(unknown).toEqual(["SUC01"]);
  });

  it("reads the reason that the email hook sends through Supabase Auth, which has no code", () => {
    expect(toAppError(new AuthApiError("too_many_codes", 429, undefined)).code).toBe(
      "too_many_codes",
    );
  });

  it.each([
    ["invalid_credentials", "invalid_credentials"],
    ["email_not_confirmed", "email_not_confirmed"],
    ["signup_disabled", "sign_up_closed"],
    ["email_exists", "email_exists"],
    ["user_already_exists", "email_exists"],
    ["email_address_invalid", "invalid_email"],
    ["weak_password", "weak_password"],
    ["same_password", "same_password"],
    ["current_password_required", "wrong_current_password"],
    ["current_password_invalid", "wrong_current_password"],
    ["over_request_rate_limit", "rate_limited"],
    ["over_email_send_rate_limit", "email_rate_limited"],
    ["unavailable", "unavailable"],
    ["otp_expired", "link_expired"],
    ["flow_state_expired", "link_expired"],
    ["session_not_found", "auth_required"],
  ])("auth %s is %s", (code, expected) => {
    expect(toAppError(new AuthApiError(RAW, 400, code)).code).toBe(expected);
  });

  it.each(["user_not_found", "user_banned"])(
    "%s reads like a wrong password, so login does not reveal the account",
    (code) => {
      expect(errorText(new AuthApiError(RAW, 400, code))).toBe(ERROR_TEXT.invalid_credentials);
    },
  );

  it.each([
    ["sign-in without connection", new AuthRetryableFetchError("Failed to fetch", 0), "network"],
    ["Auth server down", new AuthRetryableFetchError("Bad gateway", 502), "unavailable"],
    ["function without connection", new FunctionsFetchError(new TypeError()), "network"],
    ["query without connection", rejectedWith(""), "network"],
    ["upload without connection", { name: "StorageUnknownError", message: RAW }, "network"],
    ["upload over the limit", { name: "StorageApiError", statusCode: "413" }, "file_too_large"],
    ["validation", zodError(), "invalid_input"],
  ])("%s", (_what, error, expected) => {
    expect(toAppError(error).code).toBe(expected);
  });
});

describe("a limit says when to try again", () => {
  it.each([
    [1, "in 1 second"],
    [43, "in 43 seconds"],
    [60, "in 1 minute"],
    [61, "in 2 minutes"],
    [3600, "in 1 hour"],
    [3601, "in 1 hour and 1 minute"],
    [86399, "in 24 hours"],
    [undefined, "later"],
    [0, "later"],
    [Number.NaN, "later"],
  ])("%s seconds reads %s", (retryAfter, when) => {
    const refusal = { code: "INV08", message: RAW, retryAfter };
    const text = `The app reached its limit of invitations for a day. Try again ${when}.`;
    expect(toAppError(refusal).message).toBe(text);
    expect(errorText(refusal)).toBe(text);
  });
});

describe("the reference the user can quote", () => {
  it("is short, unique and shown with an unexpected failure", () => {
    const first = toAppError(new Error(RAW));
    const second = toAppError(new Error(RAW));
    expect(first.reference).toMatch(/^[0-9A-F]{8}$/);
    expect(first.reference).not.toBe(second.reference);
    expect(errorText(first)).toBe(`${ERROR_TEXT.unexpected} Reference: ${first.reference}`);
  });

  it("is the one the server logged, when the server sent it", () => {
    const failure = new AppError("unexpected", { reference: "SERVER01" });
    expect(errorText(failure)).toContain("SERVER01");
  });

  it("is absent when the person can fix the failure", () => {
    expect(toAppError(rejectedWith("23505")).reference).toBeUndefined();
  });

  it("is hidden for an error nobody has logged yet", () => {
    expect(errorText(new Error(RAW))).not.toContain("Reference");
  });
});

it("keeps the original error as cause, and does not wrap twice", () => {
  const raw = rejectedWith("23505");
  const failure = toAppError(raw);
  expect(failure.cause).toBe(raw);
  expect(toAppError(failure)).toBe(failure);
});

describe("the technical detail, which only the log may show", () => {
  it.each([
    ["a provider error", rejectedWith("23505"), { message: RAW, providerCode: "23505" }],
    ["a wrapped error", toAppError(rejectedWith("23505")), { message: RAW, providerCode: "23505" }],
    ["an Error", new Error(RAW), { message: RAW }],
    ["a string", RAW, { message: RAW }],
    ["an object without a message", {}, { message: "Error without a message" }],
  ])("%s", (_what, error, expected) => {
    expect(errorDetail(error)).toEqual(expected);
  });
});
