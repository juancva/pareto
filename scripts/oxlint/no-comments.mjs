const ruleName = String.raw`(?!(local/)?(no-comments|live-reads)(?![\w/-]))[@\w]+([/-][@\w]+)*`;
const ruleNames = String.raw`${ruleName}(\s*,\s*${ruleName})*`;
const reason = String.raw`\s+--\s+\S[\s\S]*`;

const toolDirectives = [
  String.raw`oxlint-disable(-next-line|-line)?\s+${ruleNames}${reason}`,
  String.raw`oxlint-enable(\s+${ruleNames})?(${reason})?`,
  String.raw`@ts-(expect-error|nocheck|check)(\s[\s\S]*)?`,
  String.raw`deno-(lint|fmt)-ignore(-file)?(\s[\s\S]*)?`,
  String.raw`@deno-types=\S+`,
  String.raw`@vitest-environment(-options)?\s+\S[\s\S]*`,
  String.raw`@jsx(Runtime|ImportSource|Frag)?\s+\S+`,
  String.raw`prettier-ignore(-start|-end)?`,
  String.raw`(v8|c8|istanbul) ignore (next( \d+)?|start|stop|file|if|else)(${reason})?`,
  String.raw`/\s*<reference\s[^>]*/>`,
  String.raw`[@#]__PURE__`,
].map((directive) => new RegExp(String.raw`^\s*${directive}\s*$`));

const jsTypeAnnotation = /^\*\s*@((type|satisfies|param|returns|typedef)\s+\{|import\s)/;
const disableDirective = /^\s*oxlint-disable(?<scope>-next-line|-line)?(?=\s|$)/;

const beforeItsOwnReach = ({ value, loc: { start } }) =>
  disableDirective.exec(value).groups.scope === "-line"
    ? { line: start.line - 1, column: 0 }
    : { line: start.line, column: Math.max(start.column - 1, 0) };

/** @type {Parameters<import("oxlint/plugins-dev").RuleTester["run"]>[1]} */
export const noComments = {
  meta: {
    type: "suggestion",
    schema: [
      {
        type: "object",
        properties: {
          approved: { type: "integer", minimum: 1 },
          onlyDisables: { type: "boolean" },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      staleApproval:
        "This file has fewer comments than approvedComments (oxlint.config.mts) allows. Lower its count there.",
      noComment:
        "Delete this comment. Put the reason in a name, a type or a test that fails without it. " +
        "Only a vendor or platform fact may stay, as a new count in approvedComments (oxlint.config.mts) that the owner approves. " +
        "A tool directive needs its full format, such as 'oxlint-disable-next-line <rule> -- <reason>'.",
      noSelfDisable:
        "A disable names its rules, separated by commas, and ends in ' -- reason'. It cannot name local/no-comments or local/live-reads: ask the owner to approve a new count in approvedComments (oxlint.config.mts), or an entry in packages/hooks/exceptions.ts or packages/hooks/authorization-callers.ts.",
    },
  },
  create(context) {
    const { approved = 0, onlyDisables = false } = context.options[0] ?? {};
    const isJsFile = /\.[cm]?js$/.test(context.filename);
    const isAllowed = ({ type, value }) =>
      type === "Shebang" ||
      toolDirectives.some((directive) => directive.test(value)) ||
      (isJsFile && type === "Block" && jsTypeAnnotation.test(value));

    return {
      Program(program) {
        const narrating = [];
        for (const comment of context.sourceCode.getAllComments()) {
          if (isAllowed(comment)) continue;
          if (disableDirective.test(comment.value)) {
            context.report({ loc: beforeItsOwnReach(comment), messageId: "noSelfDisable" });
          } else if (!onlyDisables) {
            narrating.push(comment);
          }
        }
        if (narrating.length > approved) {
          for (const { loc } of narrating) context.report({ loc, messageId: "noComment" });
        } else if (narrating.length < approved) {
          context.report({ node: program, messageId: "staleApproval" });
        }
      },
    };
  },
};
