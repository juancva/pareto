import { EMAIL_CATALOG, type EmailKey, isEmailKey } from "../_shared/emails/catalog.ts";
import { previewEmail } from "../_shared/emails/compose.ts";
import { isSameEmail, nameProblem, validateEmailToSave } from "../_shared/emails/validate.ts";
import { throwIfOverCallLimit } from "../_shared/over-call-limit.ts";
import { userEndpoint, type UserCall } from "../_shared/user-endpoint.ts";

const INVALID = "22023";
const STATUS_OF_REFUSAL: Record<string, number> = { "40001": 409, "42501": 403 };

async function preview({ body, ok }: UserCall, key: EmailKey): Promise<Response> {
  const check = await previewEmail(key, body.content);
  return ok(check.ok ? check.content : { problems: check.problems });
}

async function save(call: UserCall, key: EmailKey): Promise<Response> {
  const { userId, body, admin, trackError, ok, fail, failUnexpectedly } = call;
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const problem = nameProblem(name);
  if (problem) return fail(INVALID, problem, 422);
  const { version } = body;
  if (typeof version !== "number" || !Number.isInteger(version) || version < 0) {
    return fail(INVALID, "version is a whole number, 0 for the original.", 422);
  }

  const siteUrl = Deno.env.get("NEXT_PUBLIC_SITE_URL") ?? "";
  const check = validateEmailToSave(key, body.content, siteUrl);
  if (!check.ok) {
    return fail(INVALID, check.problems.map(({ message }) => message).join(" "), 422);
  }
  const { data, error } = await admin.rpc("save_email_template_version", {
    p_template_key: key,
    p_expected_version: version,
    p_name: name,
    p_content: isSameEmail(check.content, EMAIL_CATALOG[key].original) ? null : check.content,
    p_actor_id: userId,
  });
  if (!error) return ok(data);
  const status = STATUS_OF_REFUSAL[error.code];
  if (status) return fail(error.code, error.message, status);
  trackError("the email was not saved", { user_id: userId, template_key: key, code: error.code });
  return failUnexpectedly();
}

async function answer(call: UserCall): Promise<Response> {
  const { body, supabase, fail } = call;
  const { data: isAdmin, error } = await supabase.rpc("is_admin");
  if (error) {
    throwIfOverCallLimit(error);
    throw new Error(`the role could not be checked: ${error.code}`);
  }
  if (!isAdmin) return fail("42501", "Access denied", 403);

  if (!isEmailKey(body.key)) return fail(INVALID, "Unknown email.", 400);
  if (body.action === "preview") return await preview(call, body.key);
  if (body.action === "save") return await save(call, body.key);
  return fail(INVALID, "action is preview or save.", 400);
}

export const handler = userEndpoint("email-templates", answer, { maxRequestsPerMinute: 120 });

if (!Deno.env.get("EMAIL_TEMPLATES_TEST")) {
  Deno.serve(handler);
}
