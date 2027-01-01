const FACTORY_NAME = /QueryOptions$/;
const LINTED_SOURCE = /^(?:@repo\/|@\/|\.)/;
const TYPE_WRAPPERS = new Set([
  "ChainExpression",
  "ParenthesizedExpression",
  "TSAsExpression",
  "TSNonNullExpression",
  "TSSatisfiesExpression",
  "TSTypeAssertion",
]);

export const isFunction = (node) =>
  node?.type === "FunctionDeclaration" ||
  node?.type === "FunctionExpression" ||
  node?.type === "ArrowFunctionExpression";

export const isFactoryName = (name) => FACTORY_NAME.test(name);

export function unwrap(node) {
  let inner = node;
  while (inner && TYPE_WRAPPERS.has(inner.type)) inner = inner.expression;
  return inner;
}

function textOf(node) {
  if (node?.type === "Literal" && typeof node.value === "string") return node.value;
  if (node?.type === "TemplateLiteral" && node.expressions.length === 0) {
    return node.quasis[0].value.cooked;
  }
  return undefined;
}

export const keyOf = ({ computed, key, property }) => {
  const name = key ?? property;
  return !computed && name?.type === "Identifier" ? name.name : textOf(name);
};

export function* ancestorsOf(node) {
  for (let above = node.parent; above; above = above.parent) yield above;
}

export function createTracer(sourceCode) {
  function definitionOf(identifier) {
    for (let scope = sourceCode.getScope(identifier); scope; scope = scope.upper) {
      const variable = scope.set.get(identifier.name);
      if (variable) return variable.defs[0];
    }
    return undefined;
  }

  function importOf(identifier) {
    const definition = definitionOf(identifier);
    if (definition?.type !== "ImportBinding") return undefined;
    const { node: specifier, parent } = definition;
    const name = specifier.type === "ImportSpecifier" ? specifier.imported.name : "";
    return { name, source: parent.source.value };
  }

  const constantOf = (definition) =>
    definition?.type === "Variable" &&
    definition.parent.kind === "const" &&
    definition.node.id.type === "Identifier"
      ? unwrap(definition.node.init)
      : undefined;

  function valueOf(node) {
    const value = unwrap(node);
    if (value?.type !== "Identifier") return value;
    const constant = constantOf(definitionOf(value));
    return constant ? valueOf(constant) : value;
  }

  const allNames = (nodes, namesOf) => {
    const names = nodes.map(namesOf);
    return names.includes(undefined) ? undefined : names.flat();
  };

  function namesInType(type) {
    if (type?.type === "TSLiteralType") return namesIn(type.literal);
    if (type?.type === "TSUnionType") return allNames(type.types, namesInType);
    if (type?.type !== "TSTypeReference" || type.typeName.type !== "Identifier") return undefined;
    const alias = definitionOf(type.typeName)?.node;
    return alias?.type === "TSTypeAliasDeclaration" ? namesInType(alias.typeAnnotation) : undefined;
  }

  function namesIn(node) {
    const value = valueOf(node);
    if (value?.type === "ConditionalExpression") {
      return allNames([value.consequent, value.alternate], namesIn);
    }
    if (value?.type === "Identifier") {
      return namesInType(definitionOf(value)?.name.typeAnnotation?.typeAnnotation);
    }
    const text = textOf(value);
    return text === undefined ? undefined : [text];
  }

  function isFactory(node) {
    if (node?.type !== "Identifier") return false;
    const imported = importOf(node);
    if (imported) return isFactoryName(imported.name) && LINTED_SOURCE.test(imported.source);
    if (!isFactoryName(node.name)) return false;
    const definition = definitionOf(node);
    if (definition?.type === "FunctionName") return true;
    const constant = constantOf(definition);
    return isFunction(constant) || isFactory(constant);
  }

  const isFactoryOutput = (node) => {
    const value = valueOf(node);
    return value?.type === "CallExpression" && isFactory(unwrap(value.callee));
  };

  return {
    importOf,
    definitionOf,
    isFactory,
    isFactoryOutput,
    namesIn,
    valueOf,
  };
}
