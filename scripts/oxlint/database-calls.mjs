import { AUTHORIZATION_CALLERS } from "../../packages/hooks/authorization-callers.ts";
import { GATES, READS } from "../../packages/hooks/read-map.generated.ts";
import { SERVER_READS } from "../../packages/hooks/server-read-names.ts";
import { ancestorsOf, isFunction, keyOf } from "./trace-values.mjs";

const ROUTE_HANDLER = /^apps\/[^/]+\/(?:src\/)?app\/(?:.*\/)?route\.[jt]sx?$/;
const FILE_WRITES = "packages/storage/lib/file.ts";
const DATABASE_CLIENT = /(?:client|supabase)$/i;
const VALUE_CONSTRUCTOR = /^(?:\w*Array|Buffer)$/;
const REST_ADDRESS = /\brest\/v1\b/;

const isUseServer = ({ directive }) => directive === "use server";

const isInsideMutation = (node) =>
  [...ancestorsOf(node)].some(
    (above) =>
      isFunction(above) && above.parent.type === "Property" && keyOf(above.parent) === "mutationFn",
  );

const isInsideServerAction = (node) =>
  [...ancestorsOf(node)].some(
    ({ type, body }) =>
      (type === "Program" && body.some(isUseServer)) ||
      (body?.type === "BlockStatement" && body.body.some(isUseServer)),
  );

const isCalled = (member) =>
  member.parent.type === "CallExpression" && member.parent.callee === member;

function readProblem(name) {
  if (SERVER_READS.includes(name)) return "serverRead";
  if (Object.hasOwn(READS, name)) return "read";
  return GATES.includes(name) ? "gate" : undefined;
}

function endOfChain(call) {
  let end = call;
  while (end.parent.type === "MemberExpression" && keyOf(end.parent) !== "then") {
    end = end.parent.parent;
  }
  return end;
}

const ignoresTheError = ({ type, id }) =>
  type === "VariableDeclarator" &&
  id.type === "ObjectPattern" &&
  !id.properties.some((property) => property.type === "RestElement" || keyOf(property) === "error");

function isDiscarded(call) {
  let { parent } = endOfChain(call);
  while (parent.type === "AwaitExpression" || parent.type === "UnaryExpression") {
    parent = parent.parent;
  }
  return parent.type === "ExpressionStatement" || ignoresTheError(parent);
}

const isClientType = (pattern) =>
  DATABASE_CLIENT.test(pattern?.typeAnnotation?.typeAnnotation.typeName?.name ?? "");

function isDatabaseClient(node, tracer) {
  const value = tracer.valueOf(node);
  if (value?.type === "AwaitExpression") return isDatabaseClient(value.argument, tracer);
  if (value?.type === "CallExpression") return isDatabaseClient(value.callee, tracer);
  if (value?.type === "MemberExpression") return DATABASE_CLIENT.test(keyOf(value) ?? "");
  if (value?.type !== "Identifier") return false;
  return DATABASE_CLIENT.test(value.name) || isClientType(tracer.definitionOf(value)?.name);
}

export function databaseCalls({ report, file, tracer, isClientFile }) {
  const caller = AUTHORIZATION_CALLERS.find((entry) => entry.file === file);

  function goesThroughSucceed(call) {
    const { parent } = endOfChain(call);
    const checker = parent.type === "CallExpression" ? parent.callee : undefined;
    const imported = checker?.type === "Identifier" ? tracer.importOf(checker) : undefined;
    return imported?.name === "succeed" && imported.source === "@repo/db/call-function";
  }

  function writeProblem(call, isListed) {
    const isMutation = file === FILE_WRITES || isInsideMutation(call);
    const isPlaced =
      isListed || isMutation || ROUTE_HANDLER.test(file) || isInsideServerAction(call);
    if (!isPlaced) return "write";
    const isInBrowser = isMutation || isClientFile;
    const isUnchecked = isInBrowser ? !goesThroughSucceed(call) : isDiscarded(call);
    return isUnchecked ? "uncheckedWrite" : undefined;
  }

  function checkRpc(member) {
    if (!isCalled(member)) return report(member, "alias", "rpc");
    const names = tracer.namesIn(member.parent.arguments[0]);
    if (!names) return report(member.parent, "unknownName");
    for (const name of names) {
      const isListed = caller?.functions.includes(name);
      const read = readProblem(name);
      const problem = read ? !isListed && read : writeProblem(member.parent, isListed);
      if (problem) report(member.parent, problem, name);
    }
  }

  function isAboutFilesOrValues(node) {
    const holder = tracer.valueOf(node);
    const isMember = holder.type === "MemberExpression";
    const name = (isMember ? keyOf(holder) : holder.name) ?? "";
    return VALUE_CONSTRUCTOR.test(name) || (isMember && name === "storage");
  }

  function checkFrom(member) {
    if (isAboutFilesOrValues(member.object)) return;
    if (!isCalled(member)) {
      const isBound = member.parent.type === "MemberExpression" && keyOf(member.parent) === "bind";
      if (isBound || isDatabaseClient(member.object, tracer)) report(member, "alias", "from");
      return;
    }
    report(member.parent, "table");
  }

  const checkAddress = (node, text) => {
    if (REST_ADDRESS.test(text)) report(node, "restAddress");
  };

  return {
    MemberExpression(node) {
      const name = keyOf(node);
      if (name === "rpc") checkRpc(node);
      if (name === "from") checkFrom(node);
    },
    ObjectPattern(pattern) {
      const { properties, parent } = pattern;
      const copied = (name) =>
        properties.find((property) => property.key && keyOf(property) === name);
      const [rpc, from] = [copied("rpc"), copied("from")];
      if (rpc) report(rpc, "alias", "rpc");
      const isFromDatabase =
        isClientType(pattern) ||
        (parent.type === "VariableDeclarator" && isDatabaseClient(parent.init, tracer));
      if (from && isFromDatabase) report(from, "alias", "from");
    },
    Literal(node) {
      if (typeof node.value === "string") checkAddress(node, node.value);
    },
    TemplateElement: (node) => checkAddress(node, node.value.raw),
  };
}
