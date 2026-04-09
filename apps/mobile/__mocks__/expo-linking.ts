export const createURL = jest.fn((path: string) => `blueprint://${path}`);
export const parse = jest.fn((url: string) => {
  const [, query] = url.split("?");
  const queryParams: Record<string, string> = {};
  if (query) {
    for (const pair of query.split("&")) {
      const [k, v] = pair.split("=");
      if (k) queryParams[k] = v ?? "";
    }
  }
  return { queryParams };
});
