import { EMAIL_CATALOG, type EmailKey, isEmailKey } from "../_shared/emails/catalog.ts";
import { previewEmail } from "../_shared/emails/compose.ts";
import { isSameEmail, nameProblem, validateEmailToSave } from "../_shared/emails/validate.ts";
import { envelopeError, envelopeOk } from "../_shared/envelope.ts";
import { userEndpoint, type UserCall } from "../_shared/user-endpoint.ts";

const INVALID = "22023";

async function preview({ body }: UserCall, key: EmailKey): Promise<Response> {
  const check = await previewEmail(key, body.content);
  return envelopeOk(check.ok ? check.content : { problems: check.problems });
}

async function save(call: UserCall, key: EmailKey): Promise<Response> {
  const { userId, body, admin, errorContext, refuse } = call;
  errorContext.template_key = key;
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const problem = nameProblem(name);
  if (problem) return envelopeError(INVALID, problem, 422);
  const { version } = body;
  if (typeof version !== "number" || !Number.isInteger(version) || version < 0) {
    return envelopeError(INVALID, "version is a whole number, 0 for the original.", 422);
  }

  const siteUrl = Deno.env.get("NEXT_PUBLIC_SITE_URL") ?? "";
  const check = validateEmailToSave(key, body.content, siteUrl);
  if (!check.ok) {
    return envelopeError(INVALID, check.problems.map(({ message }) => message).join(" "), 422);
  }
  const { data, error } = await admin.rpc("save_email_template_version", {
    p_template_key: key,
    p_expected_version: version,
    p_name: name,
    p_content: isSameEmail(check.content, EMAIL_CATALOG[key].original) ? null : check.content,
    p_actor_id: userId,
  });
  return error ? refuse(error, "the email was not saved") : envelopeOk(data);
}

async function answer(call: UserCall): Promise<Response> {
  const { body, supabase, refuse } = call;
  const { data: isAdmin, error } = await supabase.rpc("is_admin");
  if (error) return refuse(error, "the role could not be checked");
  if (!isAdmin) return envelopeError("42501", "Access denied", 403);

  if (!isEmailKey(body.key)) return envelopeError(INVALID, "Unknown email.", 400);
  if (body.action === "preview") return await preview(call, body.key);
  if (body.action === "save") return await save(call, body.key);
  return envelopeError(INVALID, "action is preview or save.", 400);
}

export const handler = userEndpoint("email-templates", answer, { maxRequestsPerMinute: 120 });

if (!Deno.env.get("EMAIL_TEMPLATES_TEST")) {
  Deno.serve(handler);
}
