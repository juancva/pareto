import { expect, expectTypeOf, it, vi } from "vitest";
import type { DbClient } from "@repo/db/types";

import { readForServerPage } from "../server-read";

it("reads a public setting or a legal page, and refuses any other function by type", async () => {
  const rpc = vi.fn().mockResolvedValue({ data: "reply", error: null });
  const client = { rpc } as never;
  expect(await readForServerPage(client, "get_legal_page", { p_slug: "terms" })).toMatchObject({
    data: "reply",
  });
  await readForServerPage(client, "get_public_app_settings");
  expect(rpc.mock.calls).toEqual([
    ["get_legal_page", { p_slug: "terms" }],
    ["get_public_app_settings"],
  ]);

  const refused = (typed: DbClient) => [
    // @ts-expect-error a signed-in read belongs in a browser query
    readForServerPage(typed, "get_admin_users"),
    // @ts-expect-error a legal page needs its slug
    readForServerPage(typed, "get_legal_page"),
    // @ts-expect-error a gate feeds no page
    readForServerPage(typed, "is_admin"),
    // @ts-expect-error a write feeds no page
    readForServerPage(typed, "update_my_profile"),
  ];
  expectTypeOf(refused).toBeFunction();
});
