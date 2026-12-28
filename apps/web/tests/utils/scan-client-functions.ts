import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { ClientFunctionScan } from "../../../../scripts/read-map.mts";
import { runSqlLocally } from "./run-sql";

const SCAN = readFileSync(
  resolve(__dirname, "../../../../scripts/scan-client-functions.sql"),
  "utf8",
);

export function scanClientFunctions(changeToUndo = ""): ClientFunctionScan {
  return JSON.parse(
    runSqlLocally(`\\set QUIET on\nbegin;\n${changeToUndo};\n${SCAN}\nrollback;`),
  ) as ClientFunctionScan;
}
