import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import { defineConfig, globalIgnores } from "eslint/config";
import { noComments } from "./scripts/eslint/no-comments.mjs";

const codeLines = { skipBlankLines: true, skipComments: true };

const vendoredUi = ["apps/web/components/ui/**"];

export default defineConfig([
  globalIgnores([
    "**/node_modules/",
    "**/.next/",
    "**/out/",
    "**/build/",
    "**/coverage/",
    "**/next-env.d.ts",
    "**/database.types.ts",
    ".claude/worktrees/",
    ".claire/worktrees/",
    ".scratch/",
    "trees/",
    "_archived/",
    "docs-local/",
    "dogfood-output/",
  ]),
  ...nextVitals,
  ...nextTs,
  {
    files: ["**/*.{ts,tsx}"],
    rules: {
      "react-hooks/set-state-in-effect": "warn",
    },
  },
  {
    settings: { next: { rootDir: "apps/web/" }, react: { version: "19" } },
  },
  {
    files: ["apps/web/components/ui/minimal-tiptap/**"],
    rules: { "react-hooks/set-state-in-effect": "off" },
  },

  {
    files: ["**/*.{ts,tsx}"],
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_", ignoreRestSiblings: true },
      ],
    },
  },

  {
    ignores: vendoredUi,
    rules: {
      "max-lines": ["error", { max: 800, ...codeLines }],
      "max-lines-per-function": ["error", { max: 80, ...codeLines }],
      complexity: ["error", 15],
      "max-depth": ["error", 4],
      "max-params": ["error", 4],
    },
  },
  {
    files: ["**/*.test.{ts,tsx}", "**/*.spec.{ts,tsx}", "**/test.ts"],
    rules: { "max-lines-per-function": "off" },
  },
  {
    files: ["**/*.{ts,tsx,js,mjs,cjs}"],
    ignores: vendoredUi,
    plugins: { local: { rules: { "no-comments": noComments } } },
    linterOptions: { reportUnusedDisableDirectives: "error" },
    rules: { "local/no-comments": "error" },
  },
]);
