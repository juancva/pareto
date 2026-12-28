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
      name: "no-orphans",
      severity: "info",
      comment: "Orphaned modules are dead weight.",
      from: {
        orphan: true,
        pathNot: [
          "\\.d\\.ts$",
          "(^|/)index\\.(ts|tsx|js|cjs|mjs)$",
          "(^|/)next\\.config\\.",
          "(^|/)tailwind\\.config\\.",
          "(^|/)postcss\\.config\\.",
          "(^|/)jest\\.config\\.",
          "(^|/)vitest\\.config\\.",
          "\\.test\\.(ts|tsx)$",
          "\\.spec\\.(ts|tsx)$",
          "\\.stories\\.(ts|tsx)$",
        ],
      },
      to: {},
    },
    {
      name: "no-non-package-json-deps",
      severity: "warn",
      comment: "Only import packages listed in a package.json.",
      from: { pathNot: "^node_modules" },
      to: {
        dependencyTypes: ["npm-no-pkg", "npm-unknown"],
      },
    },
    {
      name: "packages-no-apps",
      severity: "error",
      comment: "packages/* must not import from apps/* — dependencies point inward.",
      from: { path: "^packages/" },
      to: { path: "^apps/" },
    },
    {
      name: "packages-by-name",
      severity: "error",
      comment: "Import a package as @repo/<name>: a relative path skips its entry points.",
      from: { path: "^((?:apps|packages)/[^/]+)/" },
      to: { path: "^packages/", pathNot: "^$1/", dependencyTypesNot: ["aliased"] },
    },
    {
      name: "package-internals-from-app",
      severity: "error",
      comment: "Import a package through its entry points, never its internal folders.",
      from: { pathNot: "^packages/" },
      to: { path: "^packages/[^/]+/src/[^/]+/" },
    },
    {
      name: "hooks-internals-from-app",
      severity: "error",
      comment:
        "Only its entry point: the realtime connection and the read map stay inside the package.",
      from: { pathNot: "^packages/hooks/" },
      to: { path: "^packages/hooks/src/", pathNot: "^packages/hooks/src/index\\.ts$" },
    },
    {
      name: "package-internals-across-packages",
      severity: "error",
      comment: "Import another package through its entry points, never its internal folders.",
      from: { path: "^packages/([^/]+)/" },
      to: { path: "^packages/[^/]+/src/[^/]+/", pathNot: "^packages/$1/" },
    },
  ],

  options: {
    moduleSystems: ["es6", "cjs", "tsd"],

    tsConfig: {
      fileName: "tsconfig.depcruise.json",
    },

    tsPreCompilationDeps: true,

    exclude: {
      path: [
        "\\.next",
        "/dist/",
        "\\.turbo",
        "/build/",
        "node_modules",
        "supabase/functions",
        "\\.test\\.(ts|tsx|js)$",
        "\\.spec\\.(ts|tsx|js)$",
        "\\.stories\\.(ts|tsx)$",
        "__tests__",
        "packages/types/src/database\\.types\\.ts",
      ],
    },

    doNotFollow: {
      path: "node_modules",
      dependencyTypes: ["npm", "npm-dev", "npm-optional", "npm-peer", "npm-bundled", "npm-no-pkg"],
    },

    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["import", "require", "node", "default", "types"],
      extensions: [".ts", ".tsx", ".mjs", ".js", ".d.ts", ".cjs"],
      mainFields: ["main", "types", "typings"],
    },

    metrics: true,

    skipAnalysisNotInRules: false,

    reporterOptions: {
      dot: {
        collapsePattern: "node_modules/(?:@[^/]+/[^/]+|[^/]+)",
      },
      archi: {
        collapsePattern: "^(?:packages|apps)/[^/]+",
      },
    },

    progress: { type: "none" },
  },
};
