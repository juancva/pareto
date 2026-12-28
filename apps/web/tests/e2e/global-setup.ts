import { afterAll, beforeAll } from "vitest";
import { close, open } from "./auth/helpers/agent-browser";
import { suiteAddress } from "../utils/suite-address";

process.env.AGENT_BROWSER_SESSION = `e2e-${process.pid}`;

beforeAll(async () => {
  await open(`${suiteAddress("APP_URL")}/login`, { timeoutMs: 30_000 });
});

afterAll(async () => {
  await close();
});
