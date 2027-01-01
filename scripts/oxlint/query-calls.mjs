import { serverPageReads } from "./server-page-reads.mjs";
import { ancestorsOf, isFactoryName, isFunction, keyOf, unwrap } from "./trace-values.mjs";

const TANSTACK_QUERY = /^@tanstack\/(?:react-query|query-core)$/;
const QUERY_FUNCTION =
  /^(?:use(?:Prefetch|Suspense)?(?:Infinite)?Quer(?:y|ies)|(?:infiniteQ|q)ueryOptions)$/;
const QUERY_OBSERVER = /^(?:Infinite)?Quer(?:y|ies)Observer$/;
const CLIENT_METHOD = /^(?:(?:fetch|prefetch)(?:Infinite)?Query|ensure(?:Infinite)?QueryData)$/;
const SHORT_CLIENT_METHOD = /^(?:query|infiniteQuery)$/;
const CACHED_DATA = /^getQuer(?:y|ies)Data$/;
const CLIENT_NAME = /queryClient$/i;

const isQueryApi = (name) => QUERY_FUNCTION.test(name) || QUERY_OBSERVER.test(name);
const isTanstack = ({ source }) => TANSTACK_QUERY.test(source?.value ?? "");
const nameOfFunction = (fn) => fn.id?.name ?? fn.parent.id?.name ?? "";

export function queryCalls(facts) {
  const { report, sourceCode } = facts;
  const checkServerPage = serverPageReads(facts);
  const { isFactory, isFactoryOutput, valueOf } = facts.tracer;

  function isListOfOutputs(node) {
    const list = valueOf(node);
    if (list?.type === "ArrayExpression") return list.elements.every(isFactoryOutput);
    if (list?.type !== "CallExpression" || keyOf(list.callee) !== "map") return false;
    const [toOptions] = list.arguments;
    return isFunction(toOptions) && isFactoryOutput(toOptions.body);
  }

  function isApproved(node) {
    if (isFactoryOutput(node)) return true;
    const options = valueOf(node);
    if (options?.type !== "ObjectExpression") return isListOfOutputs(node);
    const queries = options.properties.find(
      (property) => property.key && keyOf(property) === "queries",
    );
    return queries !== undefined && isListOfOutputs(queries.value);
  }

  function checkUse(node, name) {
    const { parent } = node;
    if (parent.type === "TSTypeQuery" || parent.type === "TSQualifiedName") return;
    const isCall = parent.type === "CallExpression" || parent.type === "NewExpression";
    if (!isCall || parent.callee !== node) return report(node, "alias", name);
    const options = parent.arguments[QUERY_OBSERVER.test(name) ? 1 : 0];
    if (!isApproved(options)) report(parent, "query", name);
  }

  function checkImport(specifier) {
    const [variable] = sourceCode.getDeclaredVariables(specifier);
    const uses = variable.references.map(({ identifier }) => identifier);
    if (specifier.type === "ImportNamespaceSpecifier") {
      for (const { parent } of uses) {
        const name = parent.type === "MemberExpression" ? keyOf(parent) : undefined;
        if (name && isQueryApi(name)) checkUse(parent, name);
      }
    } else if (specifier.type === "ImportSpecifier" && isQueryApi(specifier.imported.name)) {
      for (const use of uses) checkUse(use, specifier.imported.name);
    }
  }

  function checkFactory(name, value) {
    const made = unwrap(value);
    if (!isFactoryName(name) || !made || made.type === "ObjectExpression") return;
    if (isFactory(made) || isFactoryOutput(made)) return;
    if (!isFunction(made)) report(made, "factory");
    else if (made.body.type !== "BlockStatement" && !isFactoryOutput(made.body)) {
      report(made.body, "factory");
    }
  }

  return {
    ImportDeclaration(node) {
      if (isTanstack(node)) node.specifiers.forEach(checkImport);
    },
    ExportAllDeclaration: (node) => isTanstack(node) && report(node, "alias", "useQuery"),
    ExportNamedDeclaration(node) {
      for (const { local, exported } of node.specifiers) {
        if (isTanstack(node) && isQueryApi(local.name)) report(node, "alias", local.name);
        if (isFactoryName(exported.name) && !isFactoryName(local.name)) report(node, "factory");
      }
    },
    CallExpression(node) {
      const callee = unwrap(node.callee);
      if (callee.type !== "MemberExpression") return;
      const name = keyOf(callee) ?? "";
      const isClientMethod =
        CLIENT_METHOD.test(name) ||
        (SHORT_CLIENT_METHOD.test(name) && CLIENT_NAME.test(callee.object.name ?? ""));
      if (isClientMethod && !isApproved(node.arguments[0])) report(node, "query", name);
      if (isClientMethod || CACHED_DATA.test(name)) checkServerPage(node, name);
    },
    VariableDeclarator: ({ id, init }) => checkFactory(id.name ?? "", init),
    ReturnStatement(node) {
      const owner = [...ancestorsOf(node)].find(isFunction);
      if (owner && isFactoryName(nameOfFunction(owner)) && !isFactoryOutput(node.argument)) {
        report(node, "factory");
      }
    },
  };
}
