import { AUTHORIZATION_CALLERS } from "../../packages/hooks/src/reads/authorization-callers.ts";
import { GATES, READS } from "../../packages/hooks/src/reads/read-map.generated.ts";
import { SERVER_READS } from "../../packages/hooks/src/reads/server-read-names.ts";
import { ancestorsOf, isFunction, keyOf } from "./trace-values.mjs";

const ROUTE_HANDLER = /^apps\/[^/]+\/(?:src\/)?app\/(?:.*\/)?route\.[jt]sx?$/;
const FILE_WRITES = "packages/storage/src/file.ts";
const REST_ADDRESS = /\brest\/v1\b/;

const isUseServer = ({ directive }) => directive === "use server";

const isInsideWrite = (node) =>
  [...ancestorsOf(node)].some(
    (above) =>
      (above.type === "Program" && above.body.some(isUseServer)) ||
      (isFunction(above) &&
        ((above.parent.type === "Property" && keyOf(above.parent) === "mutationFn") ||
          (above.body.type === "BlockStatement" && above.body.body.some(isUseServer)))),
  );

const isCalled = (member) =>
  member.parent.type === "CallExpression" && member.parent.callee === member;

function problemWith(name, node, file) {
  if (SERVER_READS.includes(name)) return "serverRead";
  if (Object.hasOwn(READS, name)) return "read";
  if (GATES.includes(name)) return "gate";
  const isWriteFile = ROUTE_HANDLER.test(file) || file === FILE_WRITES;
  return isWriteFile || isInsideWrite(node) ? undefined : "write";
}

export function databaseCalls({ report, file, tracer }) {
  const caller = AUTHORIZATION_CALLERS.find((entry) => entry.file === file);

  function checkRpc(member) {
    if (!isCalled(member)) return report(member, "alias", "rpc");
    const names = tracer.namesIn(member.parent.arguments[0]);
    if (!names) return report(member.parent, "unknownName");
    for (const name of names) {
      const isListed = caller?.functions.includes(name);
      const problem = isListed ? undefined : problemWith(name, member, file);
      if (problem) report(member.parent, problem, name);
    }
  }

  function isAboutFilesOrValues(node) {
    const holder = tracer.valueOf(node);
    const isMember = holder.type === "MemberExpression";
    const name = (isMember ? keyOf(holder) : holder.name) ?? "";
    return /^[A-Z]/.test(name) || (isMember && name === "storage");
  }

  function checkFrom(member) {
    if (!isCalled(member) || isAboutFilesOrValues(member.object)) return;
    const tables = tracer.namesIn(member.parent.arguments[0]);
    if (caller && tables?.every((table) => caller.tables.includes(table))) return;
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
    ObjectPattern({ properties }) {
      const rpc = properties.find((property) => property.key && keyOf(property) === "rpc");
      if (rpc) report(rpc, "alias", "rpc");
    },
    Literal(node) {
      if (typeof node.value === "string") checkAddress(node, node.value);
    },
    TemplateElement: (node) => checkAddress(node, node.value.raw),
  };
}
