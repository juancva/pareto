import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { runSqlLocally } from "../run-sql";
import { READ_CALLS, type Person, type Step, type ViewerCase } from "./cases";

const PROBE = readFileSync(resolve(__dirname, "probe.sql"), "utf8");
const FIND_ROWS_BY_INDEX =
  "set local enable_mergejoin = off; set local enable_seqscan = off;";
const OPERATIONS = ["INSERT", "UPDATE", "DELETE"] as const;

export type Reads = Record<string, { tables: readonly string[] }>;

interface StepResult {
  error: string | null;
  changes: { table: string; operation: string; statements: number }[];
  notices: { who: string; table: string; count: number }[];
  canJoin: string[];
  altered: { who: Person; read: string }[];
  broken: string[];
}

export interface CheckedStep {
  label: string;
  step: Step;
  result: StepResult;
}

const tablesOf = (reads: Reads) => [
  ...new Set(Object.values(reads).flatMap(({ tables }) => tables)),
];

const quoteSql = (value: unknown) => `$json$${JSON.stringify(value)}$json$`;

export function inViewerTest(sql: string, reads: Reads): string {
  return runSqlLocally(`
    \\set QUIET on
    set client_min_messages = error;
    begin isolation level repeatable read;
    ${FIND_ROWS_BY_INDEX}
    \\o /dev/null
    ${PROBE}
    select probe.record_changes_of(${quoteSql(tablesOf(reads))});
    \\o
    ${sql};
    rollback;`);
}

export function runCases(cases: readonly ViewerCase[], reads: Reads): CheckedStep[] {
  const calls = Object.keys(reads).flatMap((read) =>
    (READ_CALLS[read] ?? []).map((sql) => ({ read, sql })),
  );
  const output = inViewerTest(
    `\\o /dev/null
     create table probe.call as select ${quoteSql(calls)}::jsonb as list;
     select probe.ask_everyone(0, list) from probe.call;
     \\o
     select jsonb_agg(probe.run_case(one_case, probe.call.list) order by position)
     from probe.call, jsonb_array_elements(${quoteSql(cases)}::jsonb)
       with ordinality as listed (one_case, position)`,
    reads,
  );
  const results = JSON.parse(output) as StepResult[][];
  return cases.flatMap(({ name, steps }, caseIndex) =>
    steps.map((step, index) => ({
      label: steps.length > 1 ? `${name}, step ${index + 1}` : name,
      step,
      result: results[caseIndex]![index]!,
    })),
  );
}

function findUnexpectedOutcome({ step, result }: CheckedStep): string[] {
  const problems = result.broken.map((call) => `a read broke: ${call}`);
  if (step.refuses) {
    if (!result.error?.startsWith("42501"))
      problems.push(`${step.refuses.table} accepted ${step.refuses.operation}`);
  } else if (result.error) {
    problems.push(`the change failed: ${result.error}`);
  } else if (result.changes.length === 0 && !step.changesNothing) {
    problems.push("the change altered no row");
  }
  const changed = result.changes.map(({ table }) => table);
  const announced = result.notices.map(({ table }) => table);
  return [
    ...problems,
    ...[...new Set([...changed, ...announced])]
      .filter((table) => !step.hears[table])
      .map((table) => `changed ${table}, and the case does not say who hears about it`),
    ...Object.keys(step.hears)
      .filter((table) => !changed.includes(table))
      .map((table) => `did not change ${table}`),
    ...Object.entries(step.alters ?? {}).flatMap(([read, people]) =>
      people
        .filter((who) => !result.altered.some((seen) => seen.who === who && seen.read === read))
        .map((who) => `${read} did not change for ${who}`),
    ),
  ];
}

function findWrongAudience({ step, result }: CheckedStep, reads: Reads): string[] {
  return Object.entries(step.hears).flatMap(([table, expected]) => {
    const changes = result.changes.filter((change) => change.table === table);
    const operations = changes.map(({ operation }) => operation).join(" and ");
    const statements = changes.reduce((sum, change) => sum + change.statements, 0);
    const notices = result.notices.filter((notice) => notice.table === table);
    const heard = notices.map(({ who }) => who);
    const allowed: readonly string[] = [...expected, ...(step.mayAlsoHear?.[table] ?? [])];
    const readsOfTable = Object.keys(reads).filter((read) => reads[read]!.tables.includes(table));
    return [
      ...expected
        .filter((who) => !heard.includes(who))
        .map(
          (who) =>
            `${who} did not hear about ${operations} on ${table}, which feeds ${readsOfTable.join(", ")}`,
        ),
      ...heard
        .filter((who) => !allowed.includes(who))
        .map((who) => `${who} heard about ${operations} on ${table} and must not`),
      ...notices
        .filter(({ count }) => count > statements)
        .map(({ who, count }) => `${who} heard ${count} times about ${operations} on ${table}`),
    ];
  });
}

function findStaleScreens({ step, result }: CheckedStep, reads: Reads): string[] {
  return result.altered.flatMap(({ who, read }) => {
    const changes = result.changes.filter(({ table }) => reads[read]!.tables.includes(table));
    const cause = changes.map(({ table, operation }) => `${operation} on ${table}`).join(" and ");
    if (!cause) return [`${read} changed for ${who}, but none of its tables did`];
    const topics = result.notices
      .filter(({ table }) => changes.some((change) => change.table === table))
      .map((notice) => notice.who);
    if (topics.includes("public")) return [];
    if (!topics.includes(who))
      return [`${read} changed for ${who}, who heard nothing about ${cause}`];
    if (result.canJoin.includes(who) || step.cannotJoin?.includes(who)) return [];
    return [`${read} changed for ${who}, who could not join their topic to hear about ${cause}`];
  });
}

export const findProblems = (steps: readonly CheckedStep[], reads: Reads): string[] =>
  steps.flatMap((checked) =>
    [
      ...findUnexpectedOutcome(checked),
      ...findWrongAudience(checked, reads),
      ...findStaleScreens(checked, reads),
    ].map((problem) => `${checked.label}: ${problem}`),
  );

export function findMissingCases(steps: readonly CheckedStep[], reads: Reads): string[] {
  const provenPairs = new Set(
    steps.flatMap(({ result }) =>
      result.altered.flatMap(({ read }) => {
        const causes = (reads[read]?.tables ?? []).filter((table) =>
          result.changes.some((change) => change.table === table),
        );
        return causes.length === 1 ? [`${read} ${causes[0]}`] : [];
      }),
    ),
  );
  const provenOperations = new Set(
    steps.flatMap(({ step, result }) => [
      ...result.changes.map(({ table, operation }) => `${table} ${operation}`),
      ...(step.refuses ? [`${step.refuses.table} ${step.refuses.operation}`] : []),
    ]),
  );
  return [
    ...Object.keys(reads)
      .filter((read) => !READ_CALLS[read])
      .map((read) => `${read}: READ_CALLS does not say how to call it`),
    ...Object.entries(reads).flatMap(([read, { tables }]) =>
      tables
        .filter((table) => !provenPairs.has(`${read} ${table}`))
        .map((table) => `${read}: no case changes its result through ${table} alone`),
    ),
    ...tablesOf(reads).flatMap((table) =>
      OPERATIONS.filter((operation) => !provenOperations.has(`${table} ${operation}`)).map(
        (operation) => `${table}: no case covers ${operation}`,
      ),
    ),
  ];
}
