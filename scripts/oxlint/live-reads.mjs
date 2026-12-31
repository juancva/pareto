import { relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { databaseCalls } from "./database-calls.mjs";
import { queryCalls } from "./query-calls.mjs";
import { serverCaches } from "./server-caches.mjs";
import { createTracer } from "./trace-values.mjs";

const REPO_ROOT = fileURLToPath(new URL("../..", import.meta.url));
const APPROVED_PATHS = new Set([
  "packages/hooks/lib/reads/live-query.ts",
  "packages/hooks/lib/reads/server-read.ts",
]);

const BUILD_A_QUERY =
  "Build a query with liveQueryOptions, in packages/hooks/lib/queries, and use its hook, " +
  "so the screen stays live (docs/standards/data-fetching.md).";

/** @type {Parameters<import("oxlint/plugins-dev").RuleTester["run"]>[1]} */
export const liveReads = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      read: `{{name}} is a read. ${BUILD_A_QUERY}`,
      serverRead: `{{name}} is a read. A server page calls readForServerPage, from @repo/hooks/server-read. For a screen in the browser: ${BUILD_A_QUERY}`,
      table: `Do not read a table directly. ${BUILD_A_QUERY}`,
      restAddress: `Do not call the REST address of the database. ${BUILD_A_QUERY}`,
      gate:
        "{{name}} only decides access. Only the files that the owner approved in " +
        "packages/hooks/authorization-callers.ts call it.",
      write:
        "{{name}} is not a read. Call it inside the mutationFn of a mutation, a Server Action or a Route Handler.",
      uncheckedWrite:
        "{{name}} answers its error and does not throw it, so a refusal would look like success. " +
        "Pass the call to succeed, from @repo/db/call-function, or read its error if this runs on the server.",
      serverPage:
        "Nothing refreshes what {{name}} returns here when the data changes. Use it only to choose what else to load, " +
        "and show the data with its hook, in a client component.",
      serverCache:
        "Only apps/web/lib/server-cache.ts uses {{name}}: serverCache keeps the loader, the tag and its clear() together.",
      unknownName:
        "Write the name of the database function here, or give the variable a type that lists the names.",
      alias: "Call {{name}} directly. A copy of it hides which data a screen reads.",
      query:
        "{{name}} takes only what a function named *QueryOptions returns, unchanged. " +
        "That function builds it with liveQueryOptions, in packages/hooks/lib/queries.",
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
      isClientFile: sourceCode.ast.body.some(({ directive }) => directive === "use client"),
      sourceCode,
      tracer: createTracer(sourceCode),
      report: (node, messageId, name = "") => context.report({ node, messageId, data: { name } }),
    };
    return { ...databaseCalls(facts), ...queryCalls(facts), ...serverCaches(facts) };
  },
};
