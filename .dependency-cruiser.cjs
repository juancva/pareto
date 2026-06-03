/**
 * Dependency-cruiser configuration for the Pareto monorepo.
 *
 * Resolves:
 *   - TypeScript via tsconfig.depcruise.json (flat, no workspace-package extends)
 *   - The @/ path alias -> apps/web/ (via tsconfig paths + enhancedResolveOptions.alias)
 *   - packages/* workspace imports (via tsconfig paths)
 *
 * Excludes: node_modules, build output (.next, dist), test files, mobile app, Supabase Deno fns.
 *
 * Used by /clarity-census skill for indirection metrics (ADR-0114).
 */

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    // --------------- Architecture rules ---------------
    {
      name: "no-circular",
      severity: "warn",
      comment: "Circular dependencies make flow-tracing unreliable.",
      from: {},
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
        dependencyTypes: [
          "npm-no-pkg",
          "npm-unknown",
        ],
      },
    },
    {
      // Deps point INWARD: shared packages/* must never import app code.
      // A packages/* file reaching into apps/* inverts the dependency direction
      // and breaks the cross-platform contract (web + mobile both consume
      // packages/, so an apps/web import would not resolve on mobile). This was
      // implicit before; declared here as a living doc (AR-n1).
      name: "packages-no-apps",
      severity: "error",
      comment: "packages/* must not import from apps/* — dependencies point inward.",
      from: { path: "^packages/" },
      to: { path: "^apps/" },
    },
  ],

  options: {
    /* ---- Module systems ---- */
    moduleSystems: ["es6", "cjs", "tsd"],

    /* ---- TypeScript ---- */
    tsConfig: {
      // Flat tsconfig (no workspace-package extends) at repo root.
      // Inlines all @pareto/* paths and the @/ alias.
      // apps/web/tsconfig.json was NOT used directly because it extends
      // "@pareto/config/typescript/nextjs" (a workspace package that depcruise
      // cannot resolve via TS compiler when running at the repo root).
      fileName: "tsconfig.depcruise.json",
    },

    // Follow type-only imports (import type {...}) before TS compilation.
    tsPreCompilationDeps: true,

    /* ---- Exclusions ---- */
    exclude: {
      path: [
        // Build output
        "\\.next",
        "/dist/",
        "\\.turbo",
        "/build/",
        // Dependencies (followed shallowly via doNotFollow below)
        "node_modules",
        // Deno / Supabase Edge Functions
        "supabase/functions",
        // Test, storybook, type-gen files
        "\\.test\\.(ts|tsx|js)$",
        "\\.spec\\.(ts|tsx|js)$",
        "\\.stories\\.(ts|tsx)$",
        "__tests__",
        "packages/types/src/database\\.types\\.ts",
        // Expo mobile (separate RN resolver needed)
        "^apps/mobile",
      ],
    },

    /* ---- Don't recurse into node_modules ---- */
    doNotFollow: {
      path: "node_modules",
      dependencyTypes: [
        "npm",
        "npm-dev",
        "npm-optional",
        "npm-peer",
        "npm-bundled",
        "npm-no-pkg",
      ],
    },

    /* ---- Enhanced resolver (webpack-resolve compatible) ---- */
    enhancedResolveOptions: {
      exportsFields: ["exports"],
      conditionNames: ["import", "require", "node", "default", "types"],
      extensions: [".ts", ".tsx", ".mjs", ".js", ".d.ts", ".cjs"],
      mainFields: ["main", "types", "typings"],
      // NOTE: @/ alias resolution comes from tsconfig.depcruise.json paths entry
      // "@/*": ["./apps/web/*"]. No extra alias map needed here; depcruise reads
      // tsConfig.fileName and follows paths entries automatically.
    },

    /* ---- Metrics (fan-in/out used by clarity-census) ---- */
    metrics: true,

    /* ---- Performance ---- */
    skipAnalysisNotInRules: false, // must be false to get full metrics in JSON output

    /* ---- Reporter options ---- */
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
