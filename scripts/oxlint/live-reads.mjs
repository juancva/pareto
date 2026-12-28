import { relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { databaseCalls } from "./database-calls.mjs";
import { queryCalls } from "./query-calls.mjs";
import { createTracer } from "./trace-values.mjs";

const REPO_ROOT = fileURLToPath(new URL("../..", import.meta.url));
const APPROVED_PATHS = new Set([
  "packages/hooks/src/reads/live-query.ts",
  "packages/hooks/src/reads/server-read.ts",
]);

const BUILD_A_QUERY =
  "Build a query with liveQueryOptions, in packages/hooks/src/queries, and use its hook, " +
  "so the screen stays live (docs/standards/data-fetching.md).";

/** @type {Parameters<import("oxlint/plugins-dev").RuleTester["run"]>[1]} */
export const liveReads = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      read: `{{name}} is a read. ${BUILD_A_QUERY}`,
      serverRead: `{{name}} is a read. A server page calls readForServerPage, from @repo/hooks. For a screen in the browser: ${BUILD_A_QUERY}`,
      table: `Do not read a table directly. ${BUILD_A_QUERY}`,
      restAddress: `Do not call the REST address of the database. ${BUILD_A_QUERY}`,
      gate:
        "{{name}} only decides access. Only the files that the owner approved in " +
        "packages/hooks/src/reads/authorization-callers.ts call it.",
      write:
        "{{name}} is not a read. Call it inside the mutationFn of a mutation, a Server Action or a Route Handler.",
      unknownName:
        "Write the name of the database function here, or give the variable a type that lists the names.",
      alias: "Call {{name}} directly. A copy of it hides which data a screen reads.",
      query:
        "{{name}} takes only what a function named *QueryOptions returns, unchanged. " +
        "That function builds it with liveQueryOptions, in packages/hooks/src/queries.",
      factory:
        "Return what liveQueryOptions returns, unchanged. Lint trusts every function named *QueryOptions.",
    },
  },
  create(context) {
    const file = relative(REPO_ROOT, context.filename).split(sep).join("/");
    if (APPROVED_PATHS.has(file)) return {};
    const { sourceCode } = context;
    const facts = {
      file,
      sourceCode,
      tracer: createTracer(sourceCode),
      report: (node, messageId, name = "") => context.report({ node, messageId, data: { name } }),
    };
    return { ...databaseCalls(facts), ...queryCalls(facts) };
  },
};
