import { beforeAll, describe, expect, it } from "vitest";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { scanClientFunctions } from "@/tests/utils/scan-client-functions";
import { inViewerTest } from "@/tests/utils/viewers/check-viewers";
import { READ_EXCEPTIONS } from "@repo/hooks/read-exceptions";
import { buildReadMap, type ClientFunctionScan } from "../../../../../scripts/read-map.mts";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const readsOf = (scan: ClientFunctionScan) => buildReadMap(scan, READ_EXCEPTIONS).reads;

const BREAK_RECIPIENTS = `select probe.rewrite('who_hears_about_profiles', 'SELECT id, false FROM changed', 'SELECT (1 / 0)::text::uuid, false FROM changed')`;
const BREAK_LOG = `alter table public.system_logs add constraint planted check (false) not valid`;
const DROP_MESSAGES = `select probe.rewrite('announce_change', 'c_event, topic, true', 'c_event, NULL, true')`;

const STAMP_WITH_TRANSACTION_START = `
  create function probe.stamp() returns trigger language plpgsql
    as $body$ begin new.inserted_at := timezone('utc', now()); return new; end $body$;
  create trigger stamp before insert on realtime.messages for each row execute function probe.stamp()`;
const LOSE_PARTITION_OF_TODAY = `select probe.rewrite('announce_change', 'realtime.messages_', 'realtime.missing_')`;
const SAVE_ONCE = `update public.profiles set first_name = 'Yan' where id = probe.id('member')`;

const SENDERS = `(select jsonb_agg(p.oid::regprocedure::text order by p.oid::regprocedure::text)
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where p.prokind in ('f', 'p') and n.nspname not in ('realtime', 'probe') and n.nspname !~ '^pg_'
    and pg_get_functiondef(p.oid) ~* '\\mrealtime\\M.*\\m(send|send_binary|broadcast_changes|messages)\\M')`;

const QUESTIONS = {
  senders: SENDERS,
  healthySave: "probe.save_with('select 1')",
  saveWithBrokenRecipients: `probe.save_with($plant$${BREAK_RECIPIENTS}$plant$)`,
  saveWithDroppedMessages: `probe.save_with($plant$${DROP_MESSAGES}$plant$)`,
  saveStampedWithTransactionStart: `probe.save_with($plant$${STAMP_WITH_TRANSACTION_START}$plant$)`,
  saveDroppedAfterAnother: `probe.save_with($plant$${STAMP_WITH_TRANSACTION_START}; ${SAVE_ONCE}; ${DROP_MESSAGES}$plant$)`,
  saveWithNobodyConnected: `probe.save_with($plant$${DROP_MESSAGES}; ${LOSE_PARTITION_OF_TODAY}$plant$)`,
  saveWithBrokenRecipientsAndLog: `probe.save_with($plant$${BREAK_RECIPIENTS}; ${BREAK_LOG}$plant$)`,
  payloads: `(select jsonb_agg(distinct payload - 'id') from realtime.messages
              where event = 'table_changed' and inserted_at >= timezone('utc', now())
                and payload->>'table' in ('profiles', 'app_settings'))`,
  announced: `(select jsonb_object_agg(table_name, operations) from (
                 select tgrelid::regclass::text as table_name, jsonb_agg(tgname order by tgname) as operations
                 from pg_trigger where tgfoid = 'private.announce_change()'::regprocedure group by 1) announced)`,
  recipientQueries: `(select jsonb_agg(replace(proname, 'who_hears_about_', '') order by proname) from pg_proc
                      where proname like 'who\\_hears\\_about\\_%')`,
  joins: "probe.who_can('join')",
  publishes: "probe.who_can('publish')",
};

const OTHER_SENDERS = `
  create function public.planted_call() returns void language sql
    as $$ select realtime.send('{}', 'other', 'public', true) $$;
  create function public.planted_path() returns void language plpgsql set search_path = 'realtime'
    as $$ begin perform send('{}', 'other', 'public', true); end $$;
  create procedure public.planted_insert() language sql
    as $$ insert into realtime.messages (topic, extension) values ('public', 'broadcast') $$`;

const PUBLISH_POLICY = `create policy planted on realtime.messages for insert to authenticated
  with check (realtime.topic() = 'public')`;

type Save = { name: string; notices: number; logged: Record<string, string>[] };
interface Answers {
  senders: string[];
  healthySave: Save;
  saveWithBrokenRecipients: Save;
  saveWithDroppedMessages: Save;
  saveStampedWithTransactionStart: Save;
  saveDroppedAfterAnother: Save;
  saveWithNobodyConnected: Save;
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
  let sendersWithOthers: string[];
  let screenTables: string[];

  beforeAll(() => {
    const reads = readsOf(scanClientFunctions());
    screenTables = [...new Set(Object.values(reads).flatMap(({ tables }) => tables))].sort();
    const [first = "", second = "", third = ""] = inViewerTest(
      `select jsonb_build_object(${Object.entries(QUESTIONS).flatMap(([name, sql]) => [`'${name}'`, sql])});
       ${PUBLISH_POLICY};
       select probe.who_can('publish');
       ${OTHER_SENDERS};
       select ${SENDERS}`,
      reads,
    ).split("\n");
    answers = JSON.parse(first) as Answers;
    publishesWithPolicy = JSON.parse(second) as string[];
    sendersWithOthers = JSON.parse(third) as string[];
  });

  it("gives every table a screen reads its triggers and recipient query, and no other table", () => {
    expect(Object.keys(answers.announced).sort()).toEqual(screenTables);
    expect(answers.recipientQueries).toEqual(screenTables);
    for (const operations of Object.values(answers.announced)) {
      expect(operations).toEqual(["announce_delete", "announce_insert", "announce_update"]);
    }
  });

  it("sends from one function only", () => {
    expect(answers.senders).toEqual(["private.announce_change()"]);
    expect(sendersWithOthers).toEqual([
      "planted_call()",
      "planted_insert()",
      "planted_path()",
      "private.announce_change()",
    ]);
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

  it("counts the notices also when Supabase stamps them with the start of the transaction", () => {
    expect(answers.saveStampedWithTransactionStart.logged).toEqual([]);
    expect(answers.saveDroppedAfterAnother.logged).toMatchObject([
      { error: "realtime.send dropped 7 of 7 notices" },
    ]);
  });

  it("logs nothing when Supabase has no place for the notices, because nobody connected for days", () => {
    expect(answers.saveWithNobodyConnected).toEqual({ name: "Zed", notices: 0, logged: [] });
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
