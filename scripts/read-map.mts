import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_REFETCH_MS,
  READ_EXCEPTIONS,
  type ReadExceptions,
} from "../packages/hooks/src/reads/exceptions.ts";

export interface ClientFunction {
  name: string;
  writes: boolean;
  isVolatile: boolean;
  readsTables: boolean;
  tables: string[];
  decidesAccess: boolean;
  problems: string[];
}

export interface ClientFunctionScan {
  sessionTables: string[];
  functions: ClientFunction[];
}

interface ReadMap {
  reads: Record<string, { tables: string[]; refetchMs: number }>;
  gates: string[];
  writes: string[];
  withoutTables: string[];
}

const PUBLIC_SCHEMA = "public.";
const isRead = (fn: ClientFunction) => fn.readsTables && !fn.writes;
const namesOf = (functions: ClientFunction[]) => functions.map(({ name }) => name);

const hasInputEntry = ({ inputs }: ReadExceptions, read: string, table: string) =>
  inputs.some((entry) => entry.read === read && entry.table === table);

function findFunctionProblems(functions: ClientFunction[], exceptions: ReadExceptions): string[] {
  const gates = new Set(exceptions.gates.map((entry) => entry.function));
  const seen = new Set<string>();
  return functions.flatMap((fn) => {
    const problems = fn.problems.map((problem) => `${fn.name}: ${problem}`);
    if (seen.has(fn.name)) problems.push(`${fn.name}: two functions share this name`);
    seen.add(fn.name);
    if (isRead(fn) && !gates.has(fn.name)) {
      if (fn.decidesAccess) {
        problems.push(
          `${fn.name}: returns a boolean or an id, or a policy uses it, so it decides access. It needs an approved gate entry`,
        );
      } else if (fn.tables.length === 0) {
        problems.push(`${fn.name}: reads only the session, so no notice can refresh it`);
      }
      problems.push(
        ...fn.tables
          .filter((table) => !table.startsWith(PUBLIC_SCHEMA))
          .filter((table) => !hasInputEntry(exceptions, fn.name, table))
          .map(
            (table) =>
              `${fn.name}: reads ${table}, which never sends a notice. It needs an approved input entry`,
          ),
      );
    }
    return problems;
  });
}

function findUnmatchedEntries(functions: ClientFunction[], exceptions: ReadExceptions): string[] {
  const reads = new Map(functions.filter(isRead).map((fn) => [fn.name, fn]));
  const gates = new Set(exceptions.gates.map((entry) => entry.function));
  return [
    ...[...gates]
      .filter((name) => !reads.has(name))
      .map((name) => `${name}: its gate entry matches no read`),
    ...exceptions.inputs
      .filter(({ read, table }) => gates.has(read) || !reads.get(read)?.tables.includes(table))
      .map(({ read, table }) => `${read}: its input entry for ${table} matches nothing`),
  ];
}

export function buildReadMap(scan: ClientFunctionScan, exceptions: ReadExceptions): ReadMap {
  const gates = new Set(exceptions.gates.map((entry) => entry.function));
  const reads = scan.functions.filter((fn) => isRead(fn) && !gates.has(fn.name));
  const problems = [
    ...findFunctionProblems(scan.functions, exceptions),
    ...findUnmatchedEntries(scan.functions, exceptions),
  ];
  if (reads.length === 0) problems.unshift("The scan found no read, so the map would be empty");
  if (problems.length > 0) throw new Error(`The read map is not valid.\n${problems.join("\n")}`);

  const refetchMsOf = (name: string) => {
    const intervals = exceptions.inputs
      .filter(({ read }) => read === name)
      .map(({ refetchMs }) => refetchMs);
    return intervals.length > 0 ? Math.min(...intervals) : DEFAULT_REFETCH_MS;
  };

  return {
    reads: Object.fromEntries(
      reads.map(({ name, tables }) => [
        name,
        {
          tables: tables
            .filter((table) => table.startsWith(PUBLIC_SCHEMA))
            .filter((table) => !hasInputEntry(exceptions, name, table))
            .map((table) => table.slice(PUBLIC_SCHEMA.length)),
          refetchMs: refetchMsOf(name),
        },
      ]),
    ),
    gates: namesOf(scan.functions.filter((fn) => gates.has(fn.name))),
    writes: namesOf(scan.functions.filter((fn) => fn.writes)),
    withoutTables: namesOf(scan.functions.filter((fn) => !fn.writes && !fn.readsTables)),
  };
}

export function renderReadMap({ reads, gates, writes, withoutTables }: ReadMap): string {
  return `export const READS = ${JSON.stringify(reads)} as const;
export type ReadName = keyof typeof READS;
export const GATES = ${JSON.stringify(gates)} as const;
export type GateName = (typeof GATES)[number];
export const WRITES = ${JSON.stringify(writes)} as const;
export type WriteName = (typeof WRITES)[number];
export const NAMES_WITHOUT_TABLES = ${JSON.stringify(withoutTables)} as const;
export type NameWithoutTables = (typeof NAMES_WITHOUT_TABLES)[number];
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const scan: ClientFunctionScan = JSON.parse(readFileSync(0, "utf8"));
    process.stdout.write(renderReadMap(buildReadMap(scan, READ_EXCEPTIONS)));
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
