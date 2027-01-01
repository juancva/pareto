import { describe, expect, it } from "vitest";
import { WRITES, type WriteName } from "@repo/hooks/read-map";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { runSqlLocally } from "@/tests/utils/run-sql";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const LEAVES_NO_AUDIT_ROW: Partial<Record<WriteName, string>> = {
  confirm_user_file: "a person's own file",
  soft_delete_user_file: "a person's own file, and the row stays with who deleted it",
  touch_user_activity: "it only records that the person is active",
  update_my_profile: "a person's change to their own profile",
};

const INSERTS_THE_ROW = /insert\s+into\s+"?public"?\."?audit_logs\b"?/i;
const COMMENTS = /--.*$|\/\*[\s\S]*?\*\//gm;
const CALLS = /"?\b(\w+)"?\."?(\w+)"?\s*\(/g;

function readFunctions(): Map<string, string> {
  const rows: { name: string; code: string }[] = JSON.parse(
    runSqlLocally(`
      select json_agg(json_build_object(
        'name', nspname || '.' || proname, 'code', pg_get_functiondef(pg_proc.oid)))
      from pg_proc join pg_namespace on pg_namespace.oid = pronamespace
      where nspname in ('public', 'private') and prokind = 'f'
    `),
  );
  return new Map(rows.map(({ name, code }) => [name, code.replace(COMMENTS, "")]));
}

const RECORDS_ONLY_REFUSALS = "private.answer_recorded_refusal";

function leavesAuditRow(
  functions: Map<string, string>,
  name: string,
  seen = new Set([RECORDS_ONLY_REFUSALS]),
) {
  const code = functions.get(name);
  if (!code || seen.has(name)) return false;
  seen.add(name);
  if (INSERTS_THE_ROW.test(code)) return true;
  return [...code.matchAll(CALLS)].some(([, schema, called]): boolean =>
    leavesAuditRow(functions, `${schema}.${called}`, seen),
  );
}

describe.skipIf(!RUN)("the audit row of what a browser can change (integration)", () => {
  it("every function that writes inserts one, or says why not", () => {
    const functions = readFunctions();
    const withoutRow = WRITES.filter((name) => !leavesAuditRow(functions, `public.${name}`));
    expect(
      withoutRow,
      "A browser can call these directly, which skips logAudit(): insert into public.audit_logs in the same function. If the change needs no trace, add it to LEAVES_NO_AUDIT_ROW with the reason.",
    ).toEqual(Object.keys(LEAVES_NO_AUDIT_ROW).sort());
  });
});
