export interface CapturedRequest {
  path: string;
  authorization: string | null;
  headers: Headers;
  body: string;
}

export type FetchRoutes = Record<string, () => Response>;

export async function withStubbedFetch(
  routes: FetchRoutes,
  run: (requests: CapturedRequest[]) => Promise<void>,
): Promise<void> {
  const originalFetch = globalThis.fetch;
  const requests: CapturedRequest[] = [];

  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    const path = new URL(request.url).pathname;
    requests.push({
      path,
      authorization: request.headers.get("authorization"),
      headers: request.headers,
      body: await request.text(),
    });
    const respond = Object.entries(routes).find(([prefix]) => path.startsWith(prefix))?.[1];
    return respond ? respond() : Response.json({ message: `no stub for ${path}` }, { status: 500 });
  };

  try {
    await run(requests);
  } finally {
    globalThis.fetch = originalFetch;
  }
}

const base64Url = (value: unknown) =>
  btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export function fakeUserJwt(userId: string): string {
  const expiresAt = Math.floor(Date.now() / 1000) + 3600;
  return `${base64Url({ alg: "HS256", typ: "JWT" })}.${base64Url({ sub: userId, exp: expiresAt })}.c2ln`;
}
