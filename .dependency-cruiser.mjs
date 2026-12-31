import { globSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path/posix";

const PACKAGE_ENTRIES = globSync("packages/*/package.json").flatMap((manifest) => {
  const { exports = {} } = JSON.parse(readFileSync(manifest, "utf8"));
  return Object.values(exports).map((file) => `^${RegExp.escape(join(dirname(manifest), file))}$`);
});
const TESTS = "(^|/)(__tests__|tests)/|\\.(test|spec)\\.tsx?$";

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
      name: "packages-no-apps",
      severity: "error",
      comment: "packages/* must not import from apps/*: dependencies point inward.",
      from: { path: "^packages/" },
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
      name: "tests-by-entry",
      severity: "error",
      comment:
        "Test a package through the entry points of its package.json, never its inner files.",
      from: { path: TESTS },
      to: { path: "^packages/[^/]+/src/", pathNot: PACKAGE_ENTRIES },
    },
    {
      name: "tests-stay-private",
      severity: "error",
      comment: "Only a test imports from a tests folder.",
      from: { pathNot: [TESTS, "vitest\\.(config|setup)\\.ts$"] },
      to: { path: TESTS },
    },
  ],

  options: {
    tsConfig: { fileName: "tsconfig.depcruise.json" },
    tsPreCompilationDeps: true,
    exclude: {
      path: [
        "\\.next",
        "\\.turbo",
        "node_modules",
        "supabase/functions",
        "packages/types/src/database\\.types\\.ts",
      ],
    },
    doNotFollow: { path: "node_modules" },
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["import", "require", "node", "default", "types"],
      extensions: [".ts", ".tsx", ".mjs", ".js", ".d.ts", ".cjs"],
    },
  },
};

export default config;
