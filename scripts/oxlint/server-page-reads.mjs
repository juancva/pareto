import { ancestorsOf, isFunction, keyOf, unwrap } from "./trace-values.mjs";

const LOADS_THE_CACHE =
  /^(?:(?:fetch|prefetch)(?:Infinite)?Query|ensure(?:Infinite)?QueryData|query|infiniteQuery)$/;

const isStatement = ({ type }) => /(?:Statement|Declaration)$/.test(type);

const isPromiseAll = ({ callee }) =>
  callee.type === "MemberExpression" && callee.object.name === "Promise" && keyOf(callee) === "all";

function onlyLoads(node) {
  const value = unwrap(node);
  if (value?.type === "AwaitExpression") return onlyLoads(value.argument);
  if (value?.type === "LogicalExpression") return value.operator === "&&" && onlyLoads(value.right);
  if (value?.type !== "CallExpression") return false;
  if (!isPromiseAll(value)) return LOADS_THE_CACHE.test(keyOf(unwrap(value.callee)) ?? "");
  const [loads] = value.arguments;
  return loads?.type === "ArrayExpression" && loads.elements.every(onlyLoads);
}

function isLoadingStatement(node) {
  if (node?.type === "ExpressionStatement") return onlyLoads(node.expression);
  if (node?.type === "BlockStatement") return node.body.every(isLoadingStatement);
  if (node?.type !== "IfStatement") return false;
  return (
    isLoadingStatement(node.consequent) && (!node.alternate || isLoadingStatement(node.alternate))
  );
}

function onlyChoosesWhatToLoad(read, sourceCode) {
  const owner = [...ancestorsOf(read)].find((above) => isFunction(above) || isStatement(above));
  if (owner?.type !== "VariableDeclaration") return isLoadingStatement(owner);
  if (owner.parent.type === "ExportNamedDeclaration") return false;
  return sourceCode
    .getDeclaredVariables(owner)
    .flatMap(({ references }) => references)
    .filter(({ init }) => !init)
    .every(({ identifier }) => isLoadingStatement([...ancestorsOf(identifier)].find(isStatement)));
}

export function serverPageReads({ report, sourceCode, isClientFile }) {
  return (call, name) => {
    if (isClientFile || name.startsWith("prefetch")) return;
    if (!onlyChoosesWhatToLoad(call, sourceCode)) report(call, "serverPage", name);
  };
}
