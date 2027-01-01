import { captureConsole, errorsIn, type LoggedError } from "./capture-console.ts";

export interface CapturedRequest {
  path: string;
  query: URLSearchParams;
  authorization: string | null;
  headers: Headers;
  body: string;
}

export type FetchRoutes = Record<string, () => Response | Promise<Response>>;

function whenAborted(signal: AbortSignal): Promise<never> {
  return new Promise((_resolve, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
  });
}

const { setTimeout: realSetTimeout } = globalThis;

const letPostHogCloseTheSourceFilesItRead = () =>
  new Promise<void>((resolve) => realSetTimeout(resolve, 0));

export async function withStubbedFetch(
  routes: FetchRoutes,
  run: (requests: CapturedRequest[], backgroundWork: () => Promise<void>) => Promise<void>,
): Promise<void> {
  const originalFetch = globalThis.fetch;
  const requests: CapturedRequest[] = [];
  const background: Promise<unknown>[] = [];
  const backgroundWork = async () => {
    while (background.length > 0) await Promise.all(background.splice(0));
  };
  const waitUntil = (work: Promise<unknown>) => void background.push(work);
  Object.assign(globalThis, { EdgeRuntime: { waitUntil } });

  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    const { pathname: path, searchParams: query } = new URL(request.url);
    requests.push({
      path,
      query,
      authorization: request.headers.get("authorization"),
      headers: request.headers,
      body: await request.text(),
    });
    const respond = Object.entries(routes).find(([prefix]) => path.startsWith(prefix))?.[1];
    if (!respond) return Response.json({ message: `no stub for ${path}` }, { status: 500 });
    return Promise.race([respond(), whenAborted(init?.signal ?? request.signal)]);
  };

  const keepsTheTestAlive = setInterval(() => {}, 1000);
  try {
    await run(requests, backgroundWork);
  } finally {
    clearInterval(keepsTheTestAlive);
    await backgroundWork();
    await letPostHogCloseTheSourceFilesItRead();
    globalThis.fetch = originalFetch;
    Reflect.deleteProperty(globalThis, "EdgeRuntime");
  }
}

export async function answerWithLogs(
  handler: (req: Request) => Promise<Response>,
  req: Request,
  routes: FetchRoutes = {},
): Promise<{ response: Response; logs: LoggedError[] }> {
  let response = new Response();
  const logged = await captureConsole(() =>
    withStubbedFetch(routes, async () => {
      response = await handler(req);
    }),
  );
  return { response, logs: errorsIn(logged) };
}

export const refusedByTheCallLimit = (seconds: number) =>
  Response.json(
    { code: "rate_limit_exceeded", message: "Too many requests", details: String(seconds) },
    { status: 429, headers: { "Retry-After": String(seconds) } },
  );

const base64Url = (value: unknown) =>
  btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

const YEAR_2100 = 4_102_444_800;

export function fakeUserJwt(userId: string): string {
  return `${base64Url({ alg: "HS256", typ: "JWT" })}.${base64Url({ sub: userId, exp: YEAR_2100 })}.c2ln`;
}
