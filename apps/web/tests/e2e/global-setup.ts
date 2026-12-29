import { afterAll, beforeAll } from "vitest";
import { close, open } from "./auth/helpers/agent-browser";
import { suiteAddress } from "../utils/suite-address";

process.env.AGENT_BROWSER_SESSION = `e2e-${process.pid}`;

beforeAll(async () => {
  const login = `${suiteAddress("APP_URL")}/login`;
  const answer = await fetch(login).catch(() => null);
  if (!answer?.ok) {
    throw new Error(
      `${login} ${answer ? `answers ${answer.status}` : "does not answer"}. Run pnpm dev:start first.`,
    );
  }
  await open(login, { timeoutMs: 30_000 });
});

afterAll(async () => {
  await close();
});
