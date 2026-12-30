import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { runSqlLocally } from "@/tests/utils/run-sql";
import { serviceClient, visitorClient } from "@/tests/utils/suite-clients";
import { createSignedInPerson, setProfile, type TestPerson } from "@/tests/utils/test-person";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const DENIED = "42501";
const MOVED_ON = "40001";

const newKey = () => `suite_${randomUUID()}`;
const content = (subject: string) => ({
  subject,
  body: { type: "doc", content: [{ type: "emailButton" }] },
  button_label: "Reset password",
  button_url: null,
});

describe.skipIf(!RUN)("versions of the emails (integration)", () => {
  const service = serviceClient();
  const visitor = visitorClient();
  let admin: TestPerson;
  let member: TestPerson;
  let formerAdmin: TestPerson;

  async function createAdmin(values: Record<string, unknown> = {}) {
    const person = await createSignedInPerson(service, "email-versions");
    await setProfile(service, person.id, { app_role: "admin", ...values });
    return person;
  }

  const save = (
    key: string,
    version: number | null,
    { actor = admin.id, text = content("New subject") as unknown, by = service } = {},
  ) =>
    by.rpc("save_email_template_version", {
      p_template_key: key,
      p_expected_version: version,
      p_name: " Reset ",
      p_content: text,
      p_actor_id: actor,
    });

  async function storedVersions(key: string) {
    const { data, error } = await service
      .from("email_template_versions")
      .select("version, name, subject, body, button_label, button_url, published_by")
      .eq("template_key", key)
      .order("version");
    if (error) throw new Error(`versions lookup failed: ${error.message}`);
    return data;
  }

  async function shownTo({ client }: TestPerson, key: string) {
    const { data, error } = await client.rpc("get_email_templates");
    if (error) throw new Error(`read failed: ${error.message}`);
    return (data as { template_key: string }[]).filter((email) => email.template_key === key);
  }

  const historyOf = (key: string, page = {}, { client } = admin) =>
    client.rpc("get_email_template_history", { p_template_key: key, ...page });

  beforeAll(async () => {
    [admin, member, formerAdmin] = await Promise.all([
      createAdmin({ first_name: "Ada", last_name: "Admin" }),
      createSignedInPerson(service, "email-versions"),
      createAdmin({ is_active: false, deactivated_at: new Date().toISOString() }),
    ]);
  });

  afterAll(async () => {
    await Promise.all([admin, member, formerAdmin].map(({ id }) => deleteTestUser(service, id)));
  });

  it("shows an App Admin the highest version, with its author", async () => {
    const key = newKey();
    expect(await shownTo(admin, key)).toEqual([]);
    expect((await save(key, 0)).data).toEqual({ version: 1 });
    expect((await save(key, 1, { text: content("Newer") })).data).toEqual({ version: 2 });
    expect(await shownTo(admin, key)).toEqual([
      {
        template_key: key,
        version: 2,
        name: "Reset",
        ...content("Newer"),
        published_at: expect.any(String),
        published_by_name: "Ada Admin",
      },
    ]);
  });

  it("stores the original as a version without content", async () => {
    const key = newKey();
    expect((await save(key, 0, { text: null })).error).toBeNull();
    expect(await storedVersions(key)).toEqual([
      {
        version: 1,
        name: "Reset",
        subject: null,
        body: null,
        button_label: null,
        button_url: null,
        published_by: admin.id,
      },
    ]);
  });

  it.each([
    ["a subject alone", { subject: "Only this" }],
    ["a body alone", { body: { type: "doc" } }],
    ["a button alone", { button_label: "Only this" }],
  ])("stores no version with %s", async (_what, text) => {
    const key = newKey();
    expect((await save(key, 0, { text })).error?.code).toBe("23514");
    expect(await storedVersions(key)).toEqual([]);
  });

  it("writes one Audit Log row with the author and the version, without the text", async () => {
    const key = newKey();
    await save(key, 0, { text: content("Secret plan") });
    await save(key, 0);
    const { data } = await service.from("audit_logs").select().eq("entity_id", key);
    expect(data).toEqual([
      expect.objectContaining({
        user_id: admin.id,
        action: "email_template.saved",
        entity_type: "email_template",
        before_data: null,
        after_data: { version: 1 },
      }),
    ]);
  });

  it("keeps one of several first saves at once", async () => {
    const key = newKey();
    const results = await Promise.all(Array.from({ length: 6 }, () => save(key, 0)));
    expect(results.filter(({ error }) => error === null)).toHaveLength(1);
    expect(results.filter(({ error }) => error?.code === MOVED_ON)).toHaveLength(5);
    expect(await storedVersions(key)).toHaveLength(1);
  });

  it.each([0, 2, null])("refuses a save over version 1 that opened version %j", async (opened) => {
    const key = newKey();
    await save(key, 0);
    expect((await save(key, opened)).error?.code).toBe(MOVED_ON);
    expect(await storedVersions(key)).toHaveLength(1);
  });

  describe("history", () => {
    it("lists every version, newest first, with its author and without its text", async () => {
      const key = newKey();
      await save(key, 0);
      await save(key, 1, { text: null });
      const shared = { published_at: expect.any(String), published_by_name: "Ada Admin" };
      expect((await historyOf(key)).data).toEqual({
        data: [
          { version: 2, is_original: true, ...shared },
          { version: 1, is_original: false, ...shared },
        ],
        has_more: false,
        next_cursor: null,
      });
    });

    it("reaches the first version page by page, also when a newer one arrives", async () => {
      const key = newKey();
      for (const version of [0, 1, 2]) await save(key, version);
      const seen = (reply: unknown) => {
        const { data, has_more, next_cursor } = reply as {
          data: { version: number }[];
          has_more: boolean;
          next_cursor: string | null;
        };
        return { versions: data.map(({ version }) => version), has_more, next_cursor };
      };
      const first = seen((await historyOf(key, { p_page_size: 2 })).data);
      expect(first).toMatchObject({ versions: [3, 2], has_more: true });
      await save(key, 3);
      const next = { p_page_size: 2, p_cursor: first.next_cursor };
      expect(seen((await historyOf(key, next)).data)).toEqual({
        versions: [1],
        has_more: false,
        next_cursor: null,
      });
    });

    it("refuses a cursor that it did not give", async () => {
      expect((await historyOf(newKey(), { p_cursor: "nonsense" })).error?.code).toBe("22023");
    });

    it("gives the text of one version, empty when it is the original", async () => {
      const key = newKey();
      await save(key, 0, { text: content("Older") });
      await save(key, 1, { text: null });
      const read = (version: number) =>
        admin.client.rpc("get_email_template_version", { p_template_key: key, p_version: version });
      expect((await read(1)).data).toEqual(content("Older"));
      expect((await read(2)).data).toEqual({
        subject: null,
        body: null,
        button_label: null,
        button_url: null,
      });
      expect((await read(3)).error?.code).toBe("P0002");
    });
  });

  describe("access", () => {
    const people = {
      visitor: () => visitor,
      "Standard User": () => member.client,
      "deactivated admin": () => formerAdmin.client,
    };

    it.each(Object.entries(people))("refuses to show the emails to a %s", async (_who, client) => {
      const { data, error } = await client().rpc("get_email_templates");
      expect([data, error?.code]).toEqual([null, DENIED]);
    });

    it.each(Object.entries(people))("refuses to show the history to a %s", async (_who, client) => {
      const key = newKey();
      await save(key, 0);
      const list = await client().rpc("get_email_template_history", { p_template_key: key });
      expect([list.data, list.error?.code]).toEqual([null, DENIED]);
      const args = { p_template_key: key, p_version: 1 };
      const one = await client().rpc("get_email_template_version", args);
      expect([one.data, one.error?.code]).toEqual([null, DENIED]);
    });

    it.each(Object.entries({ ...people, "App Admin": () => admin.client }))(
      "gives the browser of a %s neither the table nor the save",
      async (_who, client) => {
        const key = newKey();
        await save(key, 0);
        const versions = () => client().from("email_template_versions");
        const forged = { template_key: key, version: 2, name: "Forged" };
        expect((await versions().select("id")).error?.code).toBe(DENIED);
        expect((await versions().insert(forged)).error?.code).toBe(DENIED);
        expect((await versions().update(forged).eq("version", 1)).error?.code).toBe(DENIED);
        expect((await versions().delete().eq("version", 1)).error?.code).toBe(DENIED);
        expect((await save(key, 1, { by: client() })).error?.code).toBe(DENIED);
        expect(await storedVersions(key)).toHaveLength(1);
      },
    );

    it("refuses a save in the name of anyone who is not an active App Admin", async () => {
      const key = newKey();
      for (const actor of [member.id, formerAdmin.id, randomUUID()]) {
        expect((await save(key, 0, { actor })).error?.code).toBe(DENIED);
      }
      expect(await storedVersions(key)).toEqual([]);
    });

    it("lets the server read the versions and nothing else", async () => {
      const key = newKey();
      await save(key, 0);
      const versions = () => service.from("email_template_versions");
      const forged = { template_key: key, version: 2, name: "Forged" };
      expect((await versions().insert(forged)).error?.code).toBe(DENIED);
      expect((await versions().update(forged).eq("template_key", key)).error?.code).toBe(DENIED);
      expect((await versions().delete().eq("template_key", key)).error?.code).toBe(DENIED);
    });
  });

  it.each([
    "UPDATE public.email_template_versions SET name = 'Rewritten'",
    "DELETE FROM public.email_template_versions",
    "UPDATE public.email_template_versions SET published_by = NULL WHERE published_by IS NOT NULL",
  ])("is append-only even for the owner of the table: %s", async (sql) => {
    await save(newKey(), 0);
    expect(() => runSqlLocally(sql)).toThrow(/is append-only/);
  });

  it("lets a User who wrote versions be deleted, and keeps the version", async () => {
    const key = newKey();
    const leaving = await createAdmin();
    await save(key, 0, { actor: leaving.id });
    await deleteTestUser(service, leaving.id);
    expect(await storedVersions(key)).toMatchObject([{ version: 1, published_by: null }]);
    expect(await shownTo(admin, key)).toMatchObject([{ version: 1, published_by_name: null }]);
    expect((await historyOf(key)).data).toMatchObject({
      data: [{ version: 1, published_by_name: null }],
    });
  });
});
