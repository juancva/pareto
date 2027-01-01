import { defineConfig } from "oxlint";

const codeLines = { skipBlankLines: true, skipComments: true };

const vendoredUi = ["apps/*/components/ui/**"];
const appCode = ["apps/**/*.{ts,tsx}", "packages/**/*.{ts,tsx}"];
const appScripts = ["apps/**/*.{ts,tsx,mts,js,jsx,mjs}", "packages/**/*.{ts,tsx,mts,js,jsx,mjs}"];
const tests = ["{apps,packages}/*/tests/**", "**/*.test.{ts,tsx}"];
const testSuites = ["**/*.test.{ts,tsx}", "**/*.spec.{ts,tsx}"];
const approvedComments = {
  "apps/web/lib/supabase/proxy.ts": 1,
  "apps/web/lib/supabase/server.ts": 1,
  "apps/web/next.config.ts": 1,
};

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
    "Only subscribeToBroadcast opens a channel. LiveUpdates already listens for each query built with liveQueryOptions and for the server pages.",
};
const appShortcuts = [
  "CallExpression[callee.property.name='addEventListener'][arguments.0.value=/^key/]",
  "CallExpression[callee.name='addEventListener'][arguments.0.value=/^key/]",
  "AssignmentExpression[left.property.name=/^onkey/]",
].map((selector) => ({
  selector,
  message: "Add the key to SHORTCUT_OF_KEY in apps/web/lib/shortcuts.ts and listen there.",
}));
const ownersOfKeyListeners = [
  "apps/web/lib/shortcuts.ts",
  "apps/web/components/unsaved-changes-guard.tsx",
];
const lostCause = {
  selector:
    "CatchClause ThrowStatement > NewExpression[callee.name='AppError']:not(:has(Property[key.name='cause']))",
  message: "Pass { cause: error }: without it nobody can see why it failed.",
};
const localDateText = {
  selector: "CallExpression[callee.property.name=/^toLocale(Date|Time)String$/]",
  message:
    "Server and browser can print different days. Use formatDate* from @repo/utils with the zone from useViewerTimeZone().",
};
const restrictedInApp = [...hardCodedColors, openChannel, localDateText, lostCause];
const onlyThroughTheEntriesOfEmails = (
  group: string[],
  message: string,
  paths: { name: string; message: string }[] = [],
) => ({
  "no-restricted-imports": ["error", { paths, patterns: [{ group, message }] }] as const,
});

const emailsNeedDeno = {
  group: ["**/_shared/emails/**", "!**/_shared/emails/{catalog,validate}{,.ts}"],
  message: "Import only catalog.ts and validate.ts: the rest of the emails needs Deno.",
};
const onlyThroughOurToast = {
  name: "sonner",
  message: "Import from @/components/ui/sonner: it drops a repeated toast.",
};
const sharedScreens = [
  { name: "@/components/ui/table", message: "Use DataTable: it is a list on a phone." },
  { name: "@/components/ui/pagination", message: "Use DataTable: it owns the pages." },
  { name: "@/components/ui/empty", message: "Use EmptyState: every empty screen looks the same." },
  {
    name: "@/components/ui/dialog",
    message:
      "Use FormDialog or TaskDialog: they fill a phone. To ask yes or no, use ConfirmDialog.",
  },
];
const ownersOfSharedScreens = [
  "apps/web/components/data-table/**",
  "apps/web/components/empty-state.tsx",
  "apps/web/components/task-dialog.tsx",
  "apps/web/components/dev-toolbar/device-frame.tsx",
  "apps/web/components/admin/emails/email-history.tsx",
  ...vendoredUi,
  "{apps,packages}/*/tests/**",
];

export default defineConfig({
  plugins: ["import", "jsx-a11y", "nextjs", "react", "typescript", "vitest"],
  jsPlugins: [
    { name: "eslint-js", specifier: "oxlint-plugin-eslint" },
    { name: "next-js", specifier: "@next/eslint-plugin-next" },
    { name: "local", specifier: "./scripts/oxlint/local-rules.mjs" },
  ],
  categories: { correctness: "off" },
  options: {
    typeAware: true,
    denyWarnings: true,
    reportUnusedDisableDirectives: "error",
    respectEslintDisableDirectives: false,
  },
  env: { browser: true, builtin: true, node: true },
  settings: { next: { rootDir: "apps/*/" }, react: { version: "19" } },
  ignorePatterns: [
    "**/skills/shadcn/",
    "**/out/",
    "**/build/",
    "**/coverage/",
    "**/next-env.d.ts",
    "**/database.types.ts",
  ],
  rules: {
    "no-array-constructor": "error",
    "no-unused-expressions": "error",
    "no-unused-vars": [
      "error",
      { argsIgnorePattern: "^_", varsIgnorePattern: "^_", ignoreRestSiblings: true },
    ],
    "no-var": "error",
    "preserve-caught-error": ["error", { requireCatchParameter: true }],
    "prefer-const": "error",
    "prefer-rest-params": "error",
    "prefer-spread": "error",
    "import/no-anonymous-default-export": "error",
    "jsx-a11y/alt-text": ["error", { elements: ["img"], img: ["Image"] }],
    "jsx-a11y/aria-props": "error",
    "jsx-a11y/aria-proptypes": "error",
    "jsx-a11y/aria-unsupported-elements": "error",
    "jsx-a11y/role-has-required-aria-props": "error",
    "jsx-a11y/role-supports-aria-props": "error",
    "nextjs/google-font-display": "error",
    "nextjs/google-font-preconnect": "error",
    "nextjs/inline-script-id": "error",
    "nextjs/next-script-for-ga": "error",
    "nextjs/no-assign-module-variable": "error",
    "nextjs/no-async-client-component": "error",
    "nextjs/no-before-interactive-script-outside-document": "error",
    "nextjs/no-css-tags": "error",
    "nextjs/no-document-import-in-page": "error",
    "nextjs/no-duplicate-head": "error",
    "nextjs/no-head-element": "error",
    "nextjs/no-head-import-in-document": "error",
    "nextjs/no-html-link-for-pages": "error",
    "nextjs/no-img-element": "error",
    "nextjs/no-page-custom-font": "error",
    "nextjs/no-script-component-in-head": "error",
    "nextjs/no-styled-jsx-in-document": "error",
    "nextjs/no-sync-scripts": "error",
    "nextjs/no-title-in-document-head": "error",
    "nextjs/no-typos": "error",
    "nextjs/no-unwanted-polyfillio": "error",
    "react/display-name": "error",
    "react/error-boundaries": "error",
    "react/exhaustive-deps": "error",
    "react/globals": "error",
    "react/immutability": "error",
    "react/incompatible-library": "error",
    "react/jsx-key": "error",
    "react/jsx-no-comment-textnodes": "error",
    "react/jsx-no-duplicate-props": "error",
    "react/jsx-no-undef": "error",
    "react/no-children-prop": "error",
    "react/no-danger": "error",
    "react/no-danger-with-children": "error",
    "react/no-direct-mutation-state": "error",
    "react/no-find-dom-node": "error",
    "react/no-is-mounted": "error",
    "react/no-render-return-value": "error",
    "react/no-string-refs": "error",
    "react/no-unescaped-entities": "error",
    "react/no-unsafe": ["error", { checkAliases: true }],
    "react/preserve-manual-memoization": "error",
    "react/purity": "error",
    "react/refs": "error",
    "react/require-render-return": "error",
    "react/rules-of-hooks": "error",
    "react/set-state-in-effect": "error",
    "react/set-state-in-render": "error",
    "react/static-components": "error",
    "react/unsupported-syntax": "error",
    "react/use-memo": "error",
    "typescript/ban-ts-comment": "error",
    "typescript/no-duplicate-enum-values": "error",
    "typescript/no-empty-object-type": "error",
    "typescript/no-explicit-any": "error",
    "typescript/no-extra-non-null-assertion": "error",
    "typescript/no-misused-new": "error",
    "typescript/no-namespace": "error",
    "typescript/no-non-null-asserted-optional-chain": "error",
    "typescript/no-require-imports": "error",
    "typescript/no-this-alias": "error",
    "typescript/no-unnecessary-type-constraint": "error",
    "typescript/no-unsafe-declaration-merging": "error",
    "typescript/no-unsafe-function-type": "error",
    "typescript/no-wrapper-object-types": "error",
    "typescript/prefer-as-const": "error",
    "typescript/prefer-namespace-keyword": "error",
    "typescript/triple-slash-reference": "error",
    "next-js/no-location-assign-relative-destination": "error",
  },
  overrides: [
    {
      files: ["**/*"],
      excludeFiles: vendoredUi,
      rules: {
        "max-lines": ["error", { max: 800, ...codeLines }],
        "max-lines-per-function": ["error", { max: 80, ...codeLines }],
        complexity: ["error", 15],
        "max-depth": ["error", 4],
        "max-params": ["error", 4],
        "local/no-comments": "error",
      },
    },
    {
      files: ["**/*"],
      excludeFiles: ["supabase/functions/_shared/emails/**"],
      rules: onlyThroughTheEntriesOfEmails(
        ["**/emails/internal/**"],
        "Import catalog.ts, compose.ts or validate.ts: compose.ts checks a text before it renders it.",
      ),
    },
    {
      files: ["apps/**", "packages/**"],
      excludeFiles: ["apps/web/components/ui/sonner.tsx", ...ownersOfSharedScreens],
      rules: onlyThroughTheEntriesOfEmails(emailsNeedDeno.group, emailsNeedDeno.message, [
        onlyThroughOurToast,
        ...sharedScreens,
      ]),
    },
    {
      files: ownersOfSharedScreens,
      excludeFiles: ["apps/web/components/ui/sonner.tsx"],
      rules: onlyThroughTheEntriesOfEmails(emailsNeedDeno.group, emailsNeedDeno.message, [
        onlyThroughOurToast,
      ]),
    },
    { files: ["apps/web/components/html-renderer.tsx"], rules: { "react/no-danger": "off" } },
    {
      files: ["supabase/functions/_shared/email-elements.tsx"],
      rules: { "react/no-danger": "off" },
    },
    {
      files: ["supabase/functions/_shared/email-layout.tsx"],
      rules: { "nextjs/no-head-element": "off", "nextjs/no-img-element": "off" },
    },
    { files: vendoredUi, rules: { "local/no-comments": ["error", { onlyDisables: true }] } },
    { files: appScripts, excludeFiles: tests, rules: { "local/live-reads": "error" } },
    {
      files: testSuites,
      rules: { "max-lines-per-function": "off", "vitest/no-disabled-tests": "error" },
    },
    {
      files: appCode,
      excludeFiles: vendoredUi,
      rules: { "typescript/switch-exhaustiveness-check": "error" },
    },
    {
      files: appCode,
      excludeFiles: [...vendoredUi, ...tests],
      rules: {
        "eslint-js/no-restricted-syntax": ["error", ...restrictedInApp, ...appShortcuts],
        "typescript/no-unsafe-type-assertion": "error",
        "typescript/no-non-null-assertion": "error",
      },
    },
    {
      files: ownersOfKeyListeners,
      rules: { "eslint-js/no-restricted-syntax": ["error", ...restrictedInApp] },
    },
    {
      files: ["supabase/functions/**/*.{ts,tsx}"],
      excludeFiles: tests,
      rules: {
        "eslint-js/no-restricted-syntax": ["error", openChannel],
        "typescript/consistent-type-assertions": ["error", { assertionStyle: "never" }],
        "typescript/no-non-null-assertion": "error",
      },
    },
    ...Object.entries(approvedComments).map(([file, approved]) => ({
      files: [file],
      rules: { "local/no-comments": ["error", { approved }] },
    })),
  ],
});
