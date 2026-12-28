import { runSqlLocally } from "../utils/run-sql";

export function setup() {
  runSqlLocally("set client_min_messages = error; analyze");
}
