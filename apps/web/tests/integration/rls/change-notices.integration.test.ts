// @vitest-environment node

import { beforeAll, describe, expect, it } from "vitest";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { scanClientFunctions } from "@/tests/utils/scan-client-functions";
import { inViewerTest } from "@/tests/utils/viewers/check-viewers";
import { READ_EXCEPTIONS } from "../../../../../packages/hooks/src/reads/exceptions";
import { buildReadMap, type ClientFunctionScan } from "../../../../../scripts/read-map.mts";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const readsOf = (scan: ClientFunctionScan) => buildReadMap(scan, READ_EXCEPTIONS).reads;

const BREAK_RECIPIENTS = `select probe.rewrite('who_hears_about_profiles', 'SELECT changed.id, false', 'SELECT (1 / 0)::text::uuid, false')`;
const BREAK_LOG = `alter table public.system_logs add constraint planted check (false) not valid`;
const DROP_MESSAGES = `select probe.rewrite('announce_change', 'c_event, topic, true', 'c_event, NULL, true')`;

const QUESTIONS = {
  healthySave: "probe.save_with('select 1')",
  saveWithBrokenRecipients: `probe.save_with($plant$${BREAK_RECIPIENTS}$plant$)`,
  saveWithDroppedMessages: `probe.save_with($plant$${DROP_MESSAGES}$plant$)`,
  saveWithBrokenRecipientsAndLog: `probe.save_with($plant$${BREAK_RECIPIENTS}; ${BREAK_LOG}$plant$)`,
  payloads: `(select jsonb_agg(distinct payload - 'id') from realtime.messages
              where event = 'table_changed' and inserted_at >= timezone('utc', now())
                and payload->>'table' in ('profiles', 'app_settings'))`,
  announced: `(select jsonb_object_agg(table_name, operations) from (
                 select tgrelid::regclass::text as table_name, jsonb_agg(tgname order by tgname) as operations
                 from pg_trigger where tgfoid = 'public.announce_change()'::regprocedure group by 1) announced)`,
  recipientQueries: `(select jsonb_agg(replace(proname, 'who_hears_about_', '') order by proname) from pg_proc
                      where proname like 'who\\_hears\\_about\\_%')`,
  joins: "probe.who_can('join')",
  publishes: "probe.who_can('publish')",
};

const PUBLISH_POLICY = `create policy planted on realtime.messages for insert to authenticated
  with check (realtime.topic() = 'public')`;

type Save = { name: string; notices: number; logged: Record<string, string>[] };
interface Answers {
  healthySave: Save;
  saveWithBrokenRecipients: Save;
  saveWithDroppedMessages: Save;
  saveWithBrokenRecipientsAndLog: Save;
  payloads: unknown[];
  announced: Record<string, string[]>;
  recipientQueries: string[];
  joins: string[];
  publishes: string[];
}

describe.skipIf(!RUN)("how a change is announced (integration)", () => {
  let answers: Answers;
  let publishesWithPolicy: string[];
  let screenTables: string[];

  beforeAll(() => {
    const reads = readsOf(scanClientFunctions());
    screenTables = [...new Set(Object.values(reads).flatMap(({ tables }) => tables))].sort();
    const [first = "", second = ""] = inViewerTest(
      `select jsonb_build_object(${Object.entries(QUESTIONS).flatMap(([name, sql]) => [`'${name}'`, sql])});
       ${PUBLISH_POLICY};
       select probe.who_can('publish')`,
      reads,
    ).split("\n");
    answers = JSON.parse(first) as Answers;
    publishesWithPolicy = JSON.parse(second) as string[];
  });

  it("gives every table a screen reads its triggers and recipient query, and no other table", () => {
    expect(Object.keys(answers.announced).sort()).toEqual(screenTables);
    expect(answers.recipientQueries).toEqual(screenTables);
    for (const operations of Object.values(answers.announced)) {
      expect(operations).toEqual(["announce_delete", "announce_insert", "announce_update"]);
    }
  });

  it("says only which table changed", () => {
    expect(answers.payloads).toEqual([{ table: "app_settings" }, { table: "profiles" }]);
  });

  it("keeps the save of a signed-in person when nobody can be told, and logs why", () => {
    const { healthySave, saveWithBrokenRecipients, saveWithDroppedMessages } = answers;
    expect(healthySave).toEqual({ name: "Zed", notices: 7, logged: [] });
    expect(saveWithBrokenRecipients).toEqual({
      name: "Zed",
      notices: 0,
      logged: [{ table: "profiles", operation: "UPDATE", error: "22012 division by zero" }],
    });
    expect(saveWithDroppedMessages).toEqual({
      name: "Zed",
      notices: 0,
      logged: [
        {
          table: "profiles",
          operation: "UPDATE",
          error: "realtime.send dropped 7 of 7 notices",
        },
      ],
    });
  });

  it("keeps the save when the log fails too", () => {
    expect(answers.saveWithBrokenRecipientsAndLog).toEqual({ name: "Zed", notices: 0, logged: [] });
  });

  it("lets a person join their own topic and the public one, never another person's", () => {
    const personal = answers.joins.filter((join) => !join.endsWith("on public"));
    expect(personal).toEqual([
      "outsider on the topic of outsider",
      "southOwner on the topic of southOwner",
    ]);
    expect(answers.joins).toContain("visitor on public");
    expect(answers.joins).toContain("deactivated on public");
  });

  it("lets nobody publish on any topic", () => {
    expect(answers.publishes).toEqual([]);
    expect(publishesWithPolicy).toContain("outsider on public");
  });
});
