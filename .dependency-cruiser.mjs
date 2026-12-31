import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const PACKAGES = join(import.meta.dirname, "packages");
const ENTRIES = readdirSync(PACKAGES).flatMap((name) => {
  const { exports } = JSON.parse(readFileSync(join(PACKAGES, name, "package.json"), "utf8"));
  return Object.values(exports).map((file) => `^${join("packages", name, file)}$`);
});
const TESTS = "^packages/[^/]+/__tests__/|^apps/[^/]+/tests/";
const LISTS_OF_READS = "^packages/hooks/src/reads/(exceptions|read-map\\.generated)\\.ts$";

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
      from: { path: "^((?:apps|packages)/[^/]+)/", pathNot: TESTS },
      to: { path: "^packages/", pathNot: "^$1/", dependencyTypes: ["local"] },
    },
    {
      name: "packages-by-entry",
      severity: "error",
      comment:
        "Import only what the exports of the package.json name: the rest of src/ is private.",
      from: { path: "^(apps|packages)/" },
      to: { path: "^@repo/", couldNotResolve: true },
    },
    {
      name: "tests-of-apps-by-name",
      severity: "error",
      comment: "As packages-by-name. Only the lists of reads, which no entry offers, stay open.",
      from: { path: "^apps/[^/]+/tests/" },
      to: { path: "^packages/", pathNot: LISTS_OF_READS, dependencyTypes: ["local"] },
    },
    {
      name: "tests-of-packages-by-entry",
      severity: "error",
      comment: "Test a package through its entries. The exempt tests guard the lists of reads.",
      from: {
        path: "^(packages/[^/]+)/__tests__/",
        pathNot:
          "^packages/hooks/__tests__/(authorization-callers|live-query|read-map)\\.test\\.ts$",
      },
      to: { path: "^packages/", pathNot: ["^$1/__tests__/", ...ENTRIES] },
    },
    {
      name: "tests-are-private",
      severity: "error",
      comment: "Only a test may import a test or its helpers.",
      from: { pathNot: [TESTS, "/vitest\\.(config|setup)\\.ts$"] },
      to: { path: TESTS },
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
