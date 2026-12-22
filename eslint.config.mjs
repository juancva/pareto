import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import { defineConfig, globalIgnores } from "eslint/config";

const codeLines = { skipBlankLines: true, skipComments: true };

const vendoredUi = ["apps/web/components/ui/**"];

const toolDirective =
  /^\s*(eslint|global|exported|@ts-|deno-(lint|fmt|types)|@deno-types|@vitest-|@jsx|prettier-ignore|(v8|c8|istanbul) ignore|\/\s*<reference|[@#]__PURE__|realtime: skipped)/;
const jsTypeAnnotation = /^\*\s*@(type|satisfies|param|returns|typedef|import)\b/;

const whyCommentsOnly = {
  meta: {
    type: "suggestion",
    schema: [],
    messages: {
      noComment:
        "Delete this comment and let the code say it. Keep one only for a constraint the code cannot show, as `WHY: ` plus one short sentence.",
    },
  },
  create(context) {
    const isJsFile = /\.[cm]?js$/.test(context.filename);
    const isAllowed = ({ type, value }) =>
      type === "Shebang" ||
      value.trimStart().startsWith("WHY: ") ||
      toolDirective.test(value) ||
      (isJsFile && jsTypeAnnotation.test(value));

    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          if (!isAllowed(comment)) context.report({ loc: comment.loc, messageId: "noComment" });
        }
      },
    };
  },
};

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
    plugins: { local: { rules: { "why-comments-only": whyCommentsOnly } } },
    rules: { "local/why-comments-only": "error" },
  },
]);
