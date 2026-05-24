/**
 * Public barrel for @pareto/db.
 *
 * Bundlers resolve `createClient` via the package.json exports conditions
 * (react-native -> client.native.ts, browser/default -> client.web.ts).
 * This barrel exists so IDEs and type-only consumers can import both
 * `createClient` and `ParetoClient` from a single entry point without
 * manually reaching into platform-specific sub-paths.
 */

// ParetoClient type is platform-agnostic; sourced from the types-only file.
export type { ParetoClient } from "./client";

// createClient: the web implementation is the default. Platform-specific
// bundlers override this via the exports conditions map in package.json.
export { createClient } from "./client.web";
