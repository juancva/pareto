import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { ReactNode } from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { columnsFor } from "@/app/(app)/admin/audit-logs/columns";
import { AUDIT_ACTION_OPTIONS, ENTITY_TYPE_OPTIONS } from "@/lib/audit/types";

const MIGRATIONS_DIR = join(__dirname, "../../../../../supabase/migrations");
const FUNCTION_DEFINITION =
  /CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+"?(?:public|private)"?\."?(\w+)"?([\s\S]*?)(?=CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION|$)/gi;
const AUDIT_INSERT =
  /INSERT INTO "?public"?\."?audit_logs"?[^;]*?('[a-z_.]+'|\bCASE\b[^;]*?\bEND)\s*,\s*'([a-z_]+)'/g;
const ACTION_WRITTEN = /(?:^|\bTHEN\s+|\bELSE\s+)'([a-z_.]+)'/g;

const AUTH_EVENT = /record_auth_event\('([a-z_]+)'/g;

function newestFunctionBodies(): Map<string, string> {
  const bodies = new Map<string, string>();
  const files = readdirSync(MIGRATIONS_DIR).filter((file) => file.endsWith(".sql"));
  for (const file of files.sort()) {
    const sql = readFileSync(join(MIGRATIONS_DIR, file), "utf8");
    for (const [, name = "", body = ""] of sql.matchAll(FUNCTION_DEFINITION))
      bodies.set(name, body);
  }
  return bodies;
}

const auditRowsWrittenBySql = [...newestFunctionBodies()].flatMap(([name, body]) => [
  ...[...body.matchAll(AUDIT_INSERT)].flatMap(([, written = "", entityType]) =>
    [...written.matchAll(ACTION_WRITTEN)].map(([, action]) => ({ name, action, entityType })),
  ),
  ...[...body.matchAll(AUTH_EVENT)].map(([, action]) => ({ name, action, entityType: "auth" })),
]);

function renderAction(action: string) {
  const cell = columnsFor(() => undefined).find(({ id }) => id === "action")?.cell as (
    context: unknown,
  ) => ReactNode;
  render(cell({ row: { original: { action } } }));
}

describe("audit log filters", () => {
  it("shows every action in the same neutral colour", () => {
    AUDIT_ACTION_OPTIONS.forEach(({ value }) => renderAction(value));
    const colours = [...document.querySelectorAll<HTMLElement>("[data-slot=badge]")].map(
      (badge) => badge.dataset.variant,
    );
    expect(colours).toHaveLength(AUDIT_ACTION_OPTIONS.length);
    expect(new Set(colours)).toEqual(new Set(["secondary"]));
  });

  it("finds the database functions that write audit rows", () => {
    expect(auditRowsWrittenBySql.map(({ name }) => name)).toEqual(
      expect.arrayContaining(["deactivate_user", "reactivate_user", "change_app_role"]),
    );
  });

  it("finds the actions that the triggers of Auth record", () => {
    const events = auditRowsWrittenBySql.filter(({ name }) => name === "record_auth_event");
    expect(events.map(({ action }) => action)).toEqual(
      expect.arrayContaining(["login", "signup", "password_changed", "email_changed"]),
    );
  });

  it("finds both actions of a function that chooses one of them", () => {
    const answers = auditRowsWrittenBySql.filter(({ name }) => name === "answer_my_app_invitation");
    expect(answers.map(({ action }) => action)).toEqual([
      "app_invitation.accepted",
      "app_invitation.declined",
    ]);
  });

  it.each(auditRowsWrittenBySql)(
    "offers the $action action and $entityType entity that $name writes",
    ({ action, entityType }) => {
      expect(AUDIT_ACTION_OPTIONS.map(({ value }) => value)).toContain(action);
      expect(ENTITY_TYPE_OPTIONS.map(({ value }) => value)).toContain(entityType);
    },
  );

  it("still names an old row whose action nothing writes any more", () => {
    renderAction("user.signup");
    expect(screen.getByText("user.signup")).toBeInTheDocument();
  });
});
