import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { runSqlLocally } from "@/tests/utils/run-sql";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const MIGRATIONS = join(__dirname, "../../../../../supabase/migrations");
const migrationUntilTheNextSquash = readdirSync(MIGRATIONS).find((file) =>
  file.endsWith("_keep_only_used_fields_of_email_events.sql"),
);

it.skipIf(!RUN || !migrationUntilTheNextSquash)(
  "the migration empties the payload of old email events, and the table stays append-only (integration)",
  () => {
    const id = `old-shape-${randomUUID()}`;
    const stored = runSqlLocally(`
      \\set QUIET on
      begin;
      insert into public.email_events (svix_id, email_id, event_type, occurred_at, payload)
      values ('${id}', '${id}', 'clicked', '2026-01-01T00:00:00Z',
        '{"type": "email.clicked", "data": {"click": {"link": "https://example.com/confirm?token_hash=x"}}}');
      ${readFileSync(join(MIGRATIONS, migrationUntilTheNextSquash!), "utf8")}
      select json_build_object('email_id', email_id, 'event_type', event_type, 'payload', payload)
      from public.email_events where svix_id = '${id}';
      do $$
      begin
        update public.email_events set event_type = 'opened' where svix_id = '${id}';
        raise exception 'an email event was rewritten';
      exception when insufficient_privilege then
        null;
      end $$;
      rollback;
    `);
    expect(JSON.parse(stored)).toEqual({ email_id: id, event_type: "clicked", payload: {} });
  },
);
