/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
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
        "\\.(test|spec)\\.tsx?$",
        "__tests__",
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
