const PACKAGE_INTERNALS = "^packages/[^/]+/[^/]+/";
const TESTS = "(^|/)tests/|\\.(test|spec)\\.tsx?$";

/** @type {import('dependency-cruiser').IConfiguration} */
const config = {
  forbidden: [
    {
      name: "no-circular",
      severity: "error",
      comment: "Circular dependencies make flow-tracing unreliable.",
      from: { pathNot: "^apps/web/components/ui/" },
      to: { circular: true },
    },
    {
      name: "nothing-imports-an-app",
      severity: "error",
      comment:
        "Move the code to a package, or to supabase/functions/_shared if an Edge Function needs it: neither depends on an app.",
      from: { path: "^(packages|supabase/functions)/" },
      to: { path: "^apps/" },
    },
    {
      name: "packages-by-name",
      severity: "error",
      comment: "Import a package as @repo/<name>: a relative path skips its entry points.",
      from: { path: "^((?:apps|packages)/[^/]+)/" },
      to: { path: "^packages/", pathNot: "^$1/", dependencyTypes: ["local"] },
    },
    {
      name: "rich-text-by-its-entry",
      severity: "error",
      comment:
        "Import components/rich-text-editor.tsx: a direct import loads Tiptap with the page.",
      from: {
        path: "^apps/web/",
        pathNot: "^apps/web/components/(rich-text/|rich-text-editor\\.tsx$)",
      },
      to: { path: "^apps/web/components/rich-text/" },
    },
    {
      name: "dev-toolbar-by-its-entry",
      severity: "error",
      comment:
        "Import dev-toolbar-slot.tsx: a direct import ships the toolbar or the list of test users in production.",
      from: {
        path: "^apps/web/",
        pathNot: [
          TESTS,
          "^apps/web/(components|lib)/dev-toolbar/",
          "^apps/web/(next\\.config\\.ts|app/api/test-user-sign-in/)",
        ],
      },
      to: {
        path: "^apps/web/(components|lib)/dev-toolbar/",
        pathNot: "/dev-toolbar-slot\\.tsx$",
      },
    },
    {
      name: "entrypoint-boundary-from-app",
      severity: "error",
      comment: "Import only the files at the root of a package: its folders are private.",
      from: { pathNot: "^packages/" },
      to: { path: PACKAGE_INTERNALS },
    },
    {
      name: "entrypoint-boundary-across-packages",
      severity: "error",
      comment: "A package reaches another one only through the files at its root.",
      from: { path: "^packages/([^/]+)/", pathNot: "^packages/[^/]+/tests/" },
      to: { path: PACKAGE_INTERNALS, pathNot: "^packages/$1/" },
    },
    {
      name: "tests-through-entrypoints",
      severity: "error",
      comment: "Test a package through the files at its root, never its inner files.",
      from: { path: "^packages/([^/]+)/(?:tests/|.*\\.(?:test|spec)\\.tsx?$)" },
      to: { path: PACKAGE_INTERNALS, pathNot: "^packages/$1/tests/" },
    },
    {
      name: "tests-folder-is-private",
      severity: "error",
      comment: "Only a test imports from a tests folder.",
      from: { pathNot: [TESTS, "vitest\\.config\\.ts$"] },
      to: { path: TESTS },
    },
    {
      name: "edge-functions-stay-apart",
      severity: "error",
      comment:
        "Each Edge Function is deployed by itself: what two of them need goes in supabase/functions/_shared.",
      from: { path: "^(apps/|packages/|scripts/|supabase/functions/[^/]+/)" },
      to: { path: "^supabase/functions/[^/]+/", pathNot: ["^$1", "^supabase/functions/_shared/"] },
    },
    {
      name: "service-client-skips-row-security",
      severity: "error",
      comment:
        "createServiceClient() skips row security. Use createClient() and an RPC that checks the caller; a new file here needs a review of who can reach it.",
      from: {
        pathNot: [
          TESTS,
          "^apps/web/lib/(admin|legal)/server-actions\\.ts$",
          "^apps/web/lib/auth/record-consent\\.ts$",
          "^apps/web/app/api/test-user-sign-in/route\\.ts$",
          "^apps/web/lib/logging/index\\.ts$",
        ],
      },
      to: { path: "^apps/web/lib/supabase/service\\.ts$" },
    },
    {
      name: "supabase-client-by-lib-supabase",
      severity: "error",
      comment:
        "Use the clients of apps/web/lib/supabase: another one can carry a secret key that no rule watches.",
      from: {
        path: "^(apps|packages)/",
        pathNot: [
          TESTS,
          "^apps/web/lib/supabase/(service|anon)\\.ts$",
          "^apps/web/lib/dev-toolbar/sign-in-as-test-user\\.ts$",
        ],
      },
      to: { path: "(^|/)@supabase/supabase-js(/|$)", dependencyTypesNot: ["type-only"] },
    },
    {
      name: "posthog-by-observability",
      severity: "error",
      comment:
        "Use the functions of apps/web/lib/observability: a direct import sends events without cleaning them. In an Edge Function, use trackError.",
      from: {
        pathNot: [
          TESTS,
          "^apps/web/lib/observability/",
          "^supabase/functions/_shared/alert-in-background\\.ts$",
        ],
      },
      to: { path: "(^|/|^npm:)posthog-(js|node)(@|/|$)" },
    },
  ],

  options: {
    tsConfig: { fileName: "tsconfig.depcruise.json" },
    tsPreCompilationDeps: true,
    exclude: { path: "(^|/)\\.(next|turbo)/" },
    doNotFollow: { path: ["node_modules", "/database\\.types\\.ts$"] },
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["import", "require", "node", "default", "types"],
      extensions: [".ts", ".tsx", ".mjs", ".js", ".d.ts", ".cjs"],
    },
  },
};

export default config;
