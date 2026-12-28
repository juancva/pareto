const absoluteUrl = /^(?:[a-z][\d+.a-z-]*:|\/\/)/i;
const globalObjects = new Set(["window", "globalThis", "document", "self"]);

const isMember = (node, name) =>
  node.type === "MemberExpression" &&
  (node.computed ? node.property.value === name : node.property.name === name);

const locationRoot = (node) => {
  if (node.type === "Identifier" && node.name === "location") return node;
  const isGlobalLocation =
    isMember(node, "location") &&
    node.object.type === "Identifier" &&
    globalObjects.has(node.object.name);
  return isGlobalLocation ? node.object : null;
};

const findVariable = (sourceCode, identifier) => {
  for (let scope = sourceCode.getScope(identifier); scope; scope = scope.upper) {
    const variable = scope.set.get(identifier.name);
    if (variable) return variable;
  }
  return undefined;
};

const lastValueBefore = (variable, identifier) => {
  const definition = variable?.defs.at(-1);
  if (definition?.type !== "Variable") return null;
  const writes = variable.references.filter(
    (reference) => reference.writeExpr && reference.writeExpr.range[1] <= identifier.range[0],
  );
  return writes.at(-1)?.writeExpr ?? definition.node.init;
};

const staticPrefix = (sourceCode, node, visited = new Set()) => {
  if (!node || visited.has(node)) return null;
  visited.add(node);
  if (node.type === "Literal") return typeof node.value === "string" ? node.value : null;
  if (node.type === "BinaryExpression" && node.operator === "+") {
    return staticPrefix(sourceCode, node.left, visited);
  }
  if (node.type === "Identifier") {
    return staticPrefix(sourceCode, lastValueBefore(findVariable(sourceCode, node), node), visited);
  }
  if (node.type !== "TemplateLiteral") return null;
  const [start] = node.quasis;
  if (start.value.cooked !== "" || node.expressions.length === 0) return start.value.cooked;
  return staticPrefix(sourceCode, node.expressions[0], visited) ?? "";
};

/** @type {Parameters<import("oxlint/plugins-dev").RuleTester["run"]>[1]} */
export const noRelativeLocation = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      noRelativeLocation:
        "This reloads the whole app to open an internal page. Use redirect() while rendering, or useRouter().push() in an event handler.",
    },
  },
  create(context) {
    const { sourceCode } = context;
    const check = (node, target, property, destination) => {
      if (!isMember(target, property)) return;
      const root = locationRoot(target.object);
      if (!root || findVariable(sourceCode, root)?.defs.length > 0) return;
      const prefix = staticPrefix(sourceCode, destination);
      if (prefix !== null && !absoluteUrl.test(prefix)) {
        context.report({ node, messageId: "noRelativeLocation" });
      }
    };

    return {
      CallExpression: (node) => check(node, node.callee, "assign", node.arguments[0]),
      AssignmentExpression: (node) => check(node, node.left, "href", node.right),
    };
  },
};
