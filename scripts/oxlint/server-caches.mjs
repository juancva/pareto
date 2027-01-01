const OWNER = "apps/web/lib/server-cache.ts";
const RESTRICTED = new Set(["unstable_cache", "updateTag"]);

const isFromNextCache = ({ parent }) => parent.source?.value === "next/cache";

export function serverCaches({ report, file }) {
  if (file === OWNER) return {};

  const check = (specifier, name) => {
    if (isFromNextCache(specifier) && RESTRICTED.has(name)) report(specifier, "serverCache", name);
  };

  return {
    ImportSpecifier: (node) => check(node, node.imported.name),
    ExportSpecifier: (node) => check(node, node.local.name),
    ImportNamespaceSpecifier(node) {
      if (isFromNextCache(node)) report(node, "serverCache", "next/cache");
    },
  };
}
