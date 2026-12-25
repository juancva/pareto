import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import { defineConfig, globalIgnores } from "eslint/config";
import { noComments } from "./scripts/eslint/no-comments.mjs";

const codeLines = { skipBlankLines: true, skipComments: true };

const vendoredUi = ["apps/web/components/ui/**"];
const tests = ["apps/web/tests/**", "**/__tests__/**", "**/*.test.{ts,tsx}", "**/test.ts"];
const checkTheValue =
  "This hides a wrong value from the compiler. Check it: isRecord() or typeof, or change the type.";

const tailwindPalette =
  "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose";
const colorUtility =
  "bg|text|border|ring|inset-ring|ring-offset|from|via|to|fill|stroke|shadow|inset-shadow|drop-shadow|text-shadow|outline|decoration|divide|placeholder|accent|caret";
const namedColor =
  "black|white|gray|grey|silver|red|maroon|crimson|tomato|coral|orange|gold|yellow|olive|lime|green|teal|cyan|aqua|blue|navy|indigo|violet|purple|magenta|fuchsia|pink|brown";
const hexColor = "#(?:[\\da-fA-F]{8}|[\\da-fA-F]{6}|[\\da-fA-F]{3,4})(?![\\w-])";
const hardCodedColor = [
  `(?:^|[^\\w-])(?:${colorUtility})(?:-[xytrblse])?-(?:(?:${tailwindPalette})-\\d{2,3}|white|black)(?![\\w-])`,
  `(?:^|[^\\w-])(?:${colorUtility})(?:-[xytrblse])?-\\[(?:color:)?(?:${namedColor})\\]`,
  `--color-(?:(?:${tailwindPalette})-\\d{2,3}|white|black)(?![\\w-])`,
  `^\\s*${hexColor}\\s*$`,
  `(?:-\\[|[_:,]|(?:px|\\b0|solid|dashed|dotted|color:)\\s|gradient\\(.*)${hexColor}`,
  `(?:\\[[\\w-]+:|(?:solid|dashed|dotted)\\s)(?:${namedColor})(?![\\w-])`,
  "(?:^|[^a-zA-Z])(?:rgba?|hsla?|hwb|oklch|oklab|lch|lab|color)\\(",
].join("|");
const insideLink = ":matches(JSXAttribute[name.name='href'], Property[key.name='href']) *";
const colorProp = "/^(fill|stroke|background|color|\\w+Color)$/";
const namedColorValue = `Literal[value=/^(?:${namedColor})$/]`;
const useSemanticToken =
  "Hard-coded color. Use a semantic token from apps/web/app/globals.css, or add one there first (DESIGN.md).";
const hardCodedColors = [
  `Literal[value=/${hardCodedColor}/]:not(${insideLink})`,
  `TemplateElement[value.raw=/${hardCodedColor}/]:not(${insideLink})`,
  `JSXAttribute[name.name=${colorProp}] > ${namedColorValue}`,
  `JSXAttribute[name.name=${colorProp}] > JSXExpressionContainer > ${namedColorValue}`,
  `Property[key.name=${colorProp}] > ${namedColorValue}`,
  `JSXAttribute[name.name=${colorProp}] > JSXExpressionContainer > ConditionalExpression > ${namedColorValue}`,
  `Property[key.name=${colorProp}] > ConditionalExpression > ${namedColorValue}`,
].map((selector) => ({ selector, message: useSemanticToken }));
const openChannel = {
  selector: "CallExpression[callee.property.name='channel']",
  message:
    "Only subscribeToBroadcast opens a channel. Use useRealtimeChannel for a query, or RealtimeRefreshListener for a server-rendered page.",
};
const localDateText = {
  selector: "CallExpression[callee.property.name=/^toLocale(Date|Time)String$/]",
  message:
    "Server and browser can print different days. Use formatDate* from @repo/utils with the zone from useViewerTimeZone().",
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
    files: ["apps/web/**/*.{ts,tsx}", "packages/**/*.{ts,tsx}"],
    ignores: [...vendoredUi, ...tests],
    rules: {
      "no-restricted-syntax": ["error", ...hardCodedColors, openChannel, localDateText],
    },
  },
  {
    files: ["packages/hooks/src/subscribe-to-broadcast.ts"],
    rules: { "no-restricted-syntax": ["error", ...hardCodedColors, localDateText] },
  },
  {
    files: ["apps/web/**/*.{ts,tsx}", "packages/**/*.{ts,tsx}"],
    ignores: vendoredUi,
    languageOptions: { parserOptions: { projectService: true } },
    rules: { "@typescript-eslint/switch-exhaustiveness-check": "error" },
  },
  {
    files: ["apps/web/**/*.{ts,tsx}", "packages/**/*.{ts,tsx}"],
    ignores: [...vendoredUi, ...tests],
    rules: {
      "@typescript-eslint/no-unsafe-type-assertion": "error",
      "@typescript-eslint/no-non-null-assertion": "error",
    },
  },
  {
    files: ["supabase/functions/**/*.{ts,tsx}"],
    ignores: tests,
    rules: {
      "no-restricted-syntax": [
        "error",
        ...[
          "TSAsExpression:not([typeAnnotation.typeName.name='const'])",
          "TSTypeAssertion:not([typeAnnotation.typeName.name='const'])",
          "TSNonNullExpression",
        ].map((selector) => ({ selector, message: checkTheValue })),
        openChannel,
      ],
    },
  },
  {
    files: ["**/*.{ts,tsx,js,mjs,cjs}"],
    ignores: vendoredUi,
    plugins: { local: { rules: { "no-comments": noComments } } },
    linterOptions: { reportUnusedDisableDirectives: "error" },
    rules: { "local/no-comments": "error" },
  },
]);
