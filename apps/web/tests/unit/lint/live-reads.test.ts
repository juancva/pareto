// @vitest-environment node
import { expect, it } from "vitest";

import { explainPlanted, lintPlanted, type Planted } from "./lint-planted";

const RULE = "local(live-reads)";
const TANSTACK = '"@tanstack/react-query"';
const CLIENT = 'import { createClient } from "@repo/db";\n';
const plant = (kind: string, sources: string[]): Planted[] =>
  sources.map((code, index) => ({ code, path: `apps/web/lib/${kind}-${index}.ts` }));

const mistakes = plant("mistake", [
  `${CLIENT}export const load = () => createClient().rpc("get_admin_users");`,
  `${CLIENT}export const load = () => createClient()?.["rpc"]("get_admin_users");`,
  `${CLIENT}const name = "get_admin_users";\nexport const load = () => createClient().rpc(name);`,
  `${CLIENT}export const load = (name: string) => createClient().rpc(name as never);`,
  `${CLIENT}export const { rpc } = createClient();`,
  `${CLIENT}const client = createClient();\nexport const load = client.rpc.bind(client);`,
  `${CLIENT}export const load = () => createClient().from("profiles").select("*");`,
  `${CLIENT}const table = createClient();\nexport const load = () => table.from("profiles");`,
  `import { Supabase } from "./supabase";\nexport const load = () => Supabase.from("profiles");`,
  `${CLIENT}const client = createClient();\nexport const load = client.from.bind(client);`,
  `${CLIENT}export const read = createClient().from;`,
  `${CLIENT}export const { from } = createClient();`,
  `import type { DbClient } from "@repo/db/types";
export const load = ({ from }: DbClient) => from("profiles");`,
  `${CLIENT}export const load = () => createClient().rpc("is_admin");`,
  "export const load = (url: string) => fetch(`${url}/rest/v1/profiles`);",
  'export const load = () => fetch("http://localhost/rest/v1/rpc/get_admin_users");',
  `import { useQuery } from ${TANSTACK};
export const useUsers = () => useQuery({ queryKey: ["users"], queryFn: () => 1 });`,
  `import { useQuery as read } from ${TANSTACK};
export const useUsers = () => read({ queryKey: ["users"], queryFn: () => 1 });`,
  `import * as tanstack from ${TANSTACK};
export const useUsers = () => tanstack.useQuery({ queryKey: ["users"], queryFn: () => 1 });`,
  `import { useQuery } from ${TANSTACK};\nexport const read = useQuery;`,
  `import { useQuery } from ${TANSTACK};\nexport { useQuery };`,
  `export { useQuery as read } from ${TANSTACK};`,
  `export * from ${TANSTACK};`,
  `import { queryOptions } from ${TANSTACK};
export const users = queryOptions({ queryKey: ["users"], queryFn: () => 1 });`,
  `import { useSuspenseQuery } from ${TANSTACK};
export const useUsers = () => useSuspenseQuery({ queryKey: ["users"], queryFn: () => 1 });`,
  `import { useQueries } from ${TANSTACK};
export const useUsers = () => useQueries({ queries: [{ queryKey: ["users"], queryFn: () => 1 }] });`,
  `import { QueryObserver, type QueryClient } from ${TANSTACK};
export const watch = (client: QueryClient) => new QueryObserver(client, { queryKey: ["users"] });`,
  `import type { QueryClient } from ${TANSTACK};
export const load = (client: QueryClient) => client.fetchQuery({ queryKey: ["a"], queryFn: () => 1 });`,
  `import type { QueryClient } from ${TANSTACK};
export const load = (client: QueryClient) => client.prefetchQuery({ queryKey: ["a"], queryFn: () => 1 });`,
  `import { useQuery } from ${TANSTACK};
import { profileQueryOptions } from "@repo/hooks";
export const useName = (client: never) => useQuery({ ...profileQueryOptions(client), staleTime: 9 });`,
  `import { useQuery } from ${TANSTACK};
import { plain as usersQueryOptions } from "./plain";
export const useUsers = () => useQuery(usersQueryOptions());`,
  `import { useQuery } from ${TANSTACK};
export const useUsers = (usersQueryOptions: () => never) => useQuery(usersQueryOptions());`,
  "export const usersQueryOptions = () => ({ queryKey: ['users'], queryFn: () => 1 });",
  "export function usersQueryOptions() {\n  return { queryKey: ['users'], queryFn: () => 1 };\n}",
  "const plain = () => ({ queryKey: ['users'] });\nexport const usersQueryOptions = plain;",
  "const plain = () => ({ queryKey: ['users'] });\nexport { plain as usersQueryOptions };",
  'import { unstable_cache } from "next/cache";\nexport const read = unstable_cache(async () => 1);',
  'import { updateTag as clear } from "next/cache";\nexport const save = () => clear("users");',
  'import * as cache from "next/cache";\nexport const save = () => cache.updateTag("users");',
  'export { unstable_cache } from "next/cache";',
]);

const approved = plant("approved", [
  `import { useQuery } from ${TANSTACK};
import { profileQueryOptions } from "@repo/hooks";
export const useName = (client: never) => useQuery(profileQueryOptions(client));`,
  `"use client";
import type { QueryClient } from ${TANSTACK};
import { profileQueryOptions as mine } from "@repo/hooks";
export async function load(queryClient: QueryClient, client: never) {
  const profile = mine(client);
  await queryClient.prefetchQuery(profile);
  return queryClient.fetchQuery(profile);
}`,
  `import { useQueries } from ${TANSTACK};
import { organizationInvitationsQueryOptions, profileQueryOptions } from "@repo/hooks";
export const useBoth = (client: never, ids: string[]) => [
  useQueries({ queries: [profileQueryOptions(client)] }),
  useQueries({ queries: ids.map((id) => organizationInvitationsQueryOptions(client, id)) }),
];`,
  `import { liveQueryOptions } from "../reads/live-query";
export const ordersQueryOptions = () => liveQueryOptions();
export function openOrdersQueryOptions() {
  return liveQueryOptions();
}`,
  `import { useQuery } from ${TANSTACK};\nexport type Result = ReturnType<typeof useQuery>;`,
  "export const list = Array.from([1]);\nexport const bytes = Buffer.from('a');",
  `${CLIENT}const files = createClient().storage;
export const all = [createClient().storage.from("avatars"), files.from("files")];`,
  `export const copies = [[1]].map(Array.from);
export const start = (range: { from: Date }) => range.from;
export const length = ({ from, to }: { from: number; to: number }) => to - from;`,
  'import { revalidatePath } from "next/cache";\nexport const save = () => revalidatePath("/");',
]);

const SERVER_PAGE = `import type { QueryClient } from ${TANSTACK};
import { myOrganizationsQueryOptions } from "@repo/hooks";
export async function load(queryClient: QueryClient, client: never) {
  const mine = myOrganizationsQueryOptions(client);`;
const inServerPage = (body: string) => `${SERVER_PAGE}\n  ${body}\n}`;
const drawnByTheServer = plant(
  "drawn-by-the-server",
  [
    "return queryClient.fetchQuery(mine);",
    "const [first] = await queryClient.ensureQueryData(mine);\n  return first?.name;",
    "await queryClient.prefetchQuery(mine);\n  return queryClient.getQueryData(mine.queryKey);",
    "await queryClient.prefetchQuery(mine);\n  return queryClient.getQueriesData({ queryKey: mine.queryKey });",
    "const load = () => queryClient.fetchQuery(mine);\n  return load();",
    `const [first] = await queryClient.fetchQuery(mine);
  if (!first) return "You have no organization";`,
    `const [first] = await queryClient.fetchQuery(mine);
  const name = first?.name;
  return name;`,
  ].map(inServerPage),
);
const drawnByTheBrowser = plant("drawn-by-the-browser", [
  inServerPage("await queryClient.fetchQuery(mine);"),
  `import { organizationInvitationsQueryOptions as invitationsQueryOptions } from "@repo/hooks";
${inServerPage(`const all = await queryClient.fetchQuery(mine);
  const first = queryClient.getQueryData(mine.queryKey)?.find(({ name }) => name);
  if (first) {
    await Promise.all([
      queryClient.prefetchQuery(invitationsQueryOptions(client, first.id)),
      all.length > 1 && queryClient.prefetchQuery(mine),
    ]);
  }`)}`,
]);

const CHECKED = 'import { succeed } from "@repo/db/call-function";\n';
const WRITE = 'createClient().rpc("update_my_profile")';
const misplacedWrites = plant("misplaced-write", [
  `${CLIENT}export const load = () => ${WRITE};`,
  `${CLIENT}export const load = () => createClient().rpc("upsert_legal_page");`,
  `import { useEffect } from "react";
${CLIENT}export const useSave = () => useEffect(() => void ${WRITE}, []);`,
]);
const uncheckedWrites: Planted[] = [
  ...plant("unchecked-write", [
    `import { useMutation } from ${TANSTACK};
${CLIENT}export const useSave = () => useMutation({ mutationFn: async () => ${WRITE} });`,
    `import { useMutation } from ${TANSTACK};
${CLIENT}const succeed = (reply: unknown) => reply;
export const useSave = () => useMutation({ mutationFn: async () => succeed(${WRITE}) });`,
    `import { useMutation } from ${TANSTACK};
${CLIENT}${CHECKED}export const useSave = () =>
  useMutation({ mutationFn: () => succeed(${WRITE}.then(() => ({ data: 1, error: null }))) });`,
  ]),
  {
    path: "packages/storage/lib/file.ts",
    code: `${CLIENT}export const uploadFile = () => ${WRITE};`,
  },
  {
    path: "apps/web/components/activity-heartbeat.tsx",
    code: `"use client";\n${CLIENT}export const beat = () => createClient().rpc("touch_user_activity");`,
  },
  {
    path: "apps/web/lib/save-action.ts",
    code: `"use server";\n${CLIENT}export async function saveAction() {\n  await ${WRITE};\n}`,
  },
  {
    path: "apps/web/lib/half-read-action.ts",
    code: `"use server";\n${CLIENT}export async function saveAction() {
  const { data } = await ${WRITE};
  return data;\n}`,
  },
  {
    path: "apps/web/app/save-form.tsx",
    code: `${CLIENT}export async function save() {\n  "use server";\n  await ${WRITE};\n}`,
  },
];
const placedWrites: Planted[] = [
  {
    path: "apps/web/lib/use-save.ts",
    code: `import { useMutation } from ${TANSTACK};
${CLIENT}${CHECKED}export const useSave = () => useMutation({ mutationFn: () => succeed(${WRITE}) });`,
  },
  {
    path: "apps/web/lib/use-slow-save.ts",
    code: `import { useMutation } from ${TANSTACK};
${CLIENT}${CHECKED}export const useSave = (signal: AbortSignal) =>
  useMutation({ mutationFn: () => succeed(${WRITE}.abortSignal(signal)) });`,
  },
  {
    path: "apps/web/lib/checked-action.ts",
    code: `"use server";\n${CLIENT}export async function saveAction() {
  const { error } = await ${WRITE};
  return error;\n}`,
  },
  {
    path: "apps/web/app/api/save/route.ts",
    code: `${CLIENT}export const POST = () => ${WRITE};`,
  },
  {
    path: "apps/web/lib/server-cache.ts",
    code: 'import { unstable_cache } from "next/cache";\nexport const read = unstable_cache(async () => 1);',
  },
];

const callers = {
  asListed: {
    path: "apps/web/lib/auth/load-my-profile.ts",
    code: `${CLIENT}export const load = () => createClient().rpc("get_my_profile");`,
  },
  inVariable: {
    path: "apps/web/lib/auth/record-oauth-consent.ts",
    code: `${CLIENT}type Check = "check_user_consent" | "get_my_actor_id";
export const check = (name: Check) => createClient().rpc(name);`,
  },
  anotherFunction: {
    path: "apps/web/components/activity-heartbeat.tsx",
    code: `${CLIENT}export const load = () => createClient().rpc("get_my_profile");`,
  },
  widerVariable: {
    path: "apps/web/lib/auth/record-consent.ts",
    code: `${CLIENT}type Any = "record_consent" | "get_my_profile";
export const write = (name: Any) => createClient().rpc(name);`,
  },
  table: {
    path: "apps/web/lib/admin/server-actions.ts",
    code: `"use server";\n${CLIENT}export const load = async () => createClient().from("profiles");`,
  },
};

const elsewhere: Planted[] = [
  ...[
    "apps/second/app/users.tsx",
    "apps/web/components/ui/users.tsx",
    "packages/utils/lib/a.ts",
  ].map((path) => ({
    path,
    code: 'export const load = (c: { rpc: (name: string) => void }) => c.rpc("get_admin_users");',
  })),
  {
    path: "apps/second/src/users.js",
    code: 'export const load = (client) => client.rpc("get_admin_users");',
  },
];

const forbidden = [
  ...mistakes,
  ...drawnByTheServer,
  ...misplacedWrites,
  ...uncheckedWrites,
  ...elsewhere,
];
const allowed = [...approved, ...drawnByTheBrowser, ...placedWrites];
const broken = lintPlanted([...forbidden, ...allowed, ...Object.values(callers)]);

it.each(forbidden)("rejects in $path: $code", ({ path }) => {
  expect(broken.get(path)).toContain(RULE);
});

it.each(allowed)("accepts in $path: $code", ({ path }) => {
  expect(broken.get(path)).toEqual([]);
});

it("lets a named caller use only the functions of its entry", () => {
  const rejected = Object.entries(callers).filter(([, { path }]) => broken.get(path)?.length);
  expect(rejected.map(([name]) => name)).toEqual(["anotherFunction", "widerVariable", "table"]);
});

it("names the function to use instead", () => {
  const question = (index: number) => `apps/web/lib/question-${index}.ts`;
  const calls: [string, RegExp][] = [
    ['rpc("get_admin_users")', /get_admin_users.*liveQueryOptions/],
    ['rpc("get_legal_page")', /get_legal_page.*readForServerPage/],
    ['rpc("is_admin")', /is_admin.*authorization-callers\.ts/],
    ['rpc("update_my_profile")', /update_my_profile.*mutationFn/],
    ['from("profiles")', /liveQueryOptions/],
  ];
  const explained = explainPlanted(
    calls.map(([call], index) => ({
      path: question(index),
      code: `${CLIENT}export const load = () => createClient().${call};`,
    })),
  );
  calls.forEach(([, advice], index) =>
    expect(explained.get(question(index))).toEqual([expect.stringMatching(advice)]),
  );
});

const READ =
  'export const load = (c: { rpc: (name: string) => void }) => c.rpc("get_admin_users");';
const disabled = ["apps/web/lib", "apps/second/lib", "apps/web/components/ui"].flatMap((folder) =>
  [
    `// oxlint-disable-next-line local/live-reads -- it is urgent\n${READ}`,
    `${READ} // oxlint-disable-line local/live-reads -- it is urgent`,
    `/* oxlint-disable-next-line live-reads -- it is urgent */\n${READ}`,
    `/* oxlint-disable local/live-reads -- it is urgent */\n${READ}`,
    `/* oxlint-disable no-var, local/live-reads -- it is urgent */\n${READ}`,
    `/* oxlint-disable */\n${READ}`,
    `// realtime: skipped: it is static: authorized by Ana on 2026-01-31\n${READ}`,
  ].map((code, index) => ({ path: `${folder}/disabled-${index}.ts`, code })),
);
const stillBroken = lintPlanted(disabled);

it.each(disabled)("fails when a comment turns the rule off in $path: $code", ({ path }) => {
  expect(stillBroken.get(path)?.join()).toMatch(/local\((?:live-reads|no-comments)\)/);
});
