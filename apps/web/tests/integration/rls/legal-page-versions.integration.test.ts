import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { runSqlLocally } from "@/tests/utils/run-sql";
import { suiteAddress } from "../../utils/suite-address";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");
const SUPABASE_URL = suiteAddress("SUPABASE_URL");
const PASSWORD = "Password123!";
const DENIED = "42501";
const REFUSED = "22023";

const newClient = (key: string | undefined) =>
  createClient(SUPABASE_URL, key || "unset", {
    auth: { persistSession: false, autoRefreshToken: false },
  });

const newText = () => `<p>Terms ${randomUUID()}</p>`;

describe.skipIf(!RUN)("versions of the legal pages (integration)", () => {
  const service = newClient(process.env.SUPABASE_SERVICE_ROLE_KEY);
  const visitor = newClient(process.env.SUPABASE_PUBLISHABLE_KEY);
  const admin = newClient(process.env.SUPABASE_PUBLISHABLE_KEY);
  let adminId: string;
  let original: { title: string; content_html: string };

  async function createAdmin(client: SupabaseClient): Promise<string> {
    const { data, error } = await client.auth.signUp({
      email: `legal-versions-${randomUUID()}@example.test`,
      password: PASSWORD,
    });
    if (error || !data.user) throw new Error(`signUp failed: ${error?.message}`);
    const { error: roleError } = await service
      .from("profiles")
      .update({ app_role: "admin" })
      .eq("id", data.user.id);
    if (roleError) throw new Error(`role fixture failed: ${roleError.message}`);
    return data.user.id;
  }

  async function currentDate(): Promise<string | undefined> {
    const { data, error } = await service
      .from("legal_pages")
      .select("updated_at")
      .eq("slug", "terms")
      .maybeSingle<{ updated_at: string }>();
    if (error) throw new Error(`date lookup failed: ${error.message}`);
    return data?.updated_at;
  }

  const save = async (
    contentHtml: string,
    { actor = adminId, isPublished = true, title = "Terms of Service" } = {},
  ) =>
    service.rpc("upsert_legal_page", {
      p_slug: "terms",
      p_title: title,
      p_content_html: contentHtml,
      p_is_published: isPublished,
      p_expected_updated_at: await currentDate(),
      p_actor_id: actor,
    });

  async function publish(contentHtml: string, options?: Parameters<typeof save>[1]) {
    const { error } = await save(contentHtml, options);
    if (error) throw new Error(`publish failed: ${error.message}`);
    return shownVersion();
  }

  async function shownVersion(): Promise<number> {
    const { data, error } = await visitor.rpc("get_legal_page", { p_slug: "terms" });
    if (error || !data) throw new Error(`read failed: ${error?.message ?? "not published"}`);
    return (data as { version: number }).version;
  }

  async function storedVersions() {
    const { data, error } = await service
      .from("legal_page_versions")
      .select("version, title, content_html, published_by")
      .eq("slug", "terms")
      .order("version");
    if (error) throw new Error(`versions lookup failed: ${error.message}`);
    return data;
  }

  const accept = (version: number | string, documentType = "terms_of_service") =>
    service.rpc("record_consent", {
      p_user_id: adminId,
      p_document_type: documentType,
      p_document_version: String(version),
    });

  async function consents() {
    const { data, error } = await service
      .from("user_consents")
      .select("document_type, document_version")
      .eq("user_id", adminId);
    if (error) throw new Error(`consents lookup failed: ${error.message}`);
    return data;
  }

  beforeAll(async () => {
    adminId = await createAdmin(admin);
    const { data, error } = await service
      .from("legal_pages")
      .select("title, content_html")
      .eq("slug", "terms")
      .single();
    if (error) throw new Error(`terms lookup failed: ${error.message}`);
    original = data;
  });

  beforeEach(async () => {
    await publish(newText());
  });

  afterAll(async () => {
    await publish(original.content_html, { title: original.title });
    await deleteTestUser(service, adminId);
  });

  it("gives the page the text of its current version", async () => {
    const text = newText();
    const before = await shownVersion();
    expect(await publish(text)).toBe(before + 1);
    expect((await storedVersions()).at(-1)).toEqual({
      version: before + 1,
      title: "Terms of Service",
      content_html: text,
      published_by: adminId,
    });
  });

  it("has a version with the same text for every published page", () => {
    const withoutOne = runSqlLocally(`
      select slug from public.legal_pages page
      where is_published and deleted_at is null and not exists (
        select from public.legal_page_versions kept
        where (kept.slug, kept.version, kept.title, kept.content_html)
          = (page.slug, page.version, page.title, page.content_html)
      )
    `);
    expect(withoutOne).toBe("");
  });

  it("keeps the replaced text", async () => {
    const text = newText();
    const version = await publish(text);
    await publish(newText());
    const kept = (await storedVersions()).find((stored) => stored.version === version);
    expect(kept?.content_html).toBe(text);
  });

  it("creates no version when the same title and text are published again", async () => {
    const text = newText();
    const version = await publish(text);
    expect(await publish(text)).toBe(version);
    expect((await save(text, { isPublished: false })).error).toBeNull();
    expect(await publish(text)).toBe(version);
    expect(await publish(text, { title: "New title" })).toBe(version + 1);
  });

  it("creates no version for a text that is saved without publishing it", async () => {
    const before = await storedVersions();
    expect((await save(newText(), { isPublished: false })).error).toBeNull();
    expect(await storedVersions()).toEqual(before);
  });

  it.each(["", "  ", "<p></p>", "<p>&nbsp;</p>", "<p>\u00a0<br></p>"])(
    "refuses to publish %j and keeps the page as it was",
    async (empty) => {
      const before = await visitor.rpc("get_legal_page", { p_slug: "terms" });
      const versions = await storedVersions();
      expect((await save(empty)).error?.code).toBe(REFUSED);
      const after = await visitor.rpc("get_legal_page", { p_slug: "terms" });
      expect(after.data).toEqual(before.data);
      expect(await storedVersions()).toEqual(versions);
    },
  );

  it("creates the page when it does not exist, as in a new production database", async () => {
    const { error: removal } = await service.from("legal_pages").delete().eq("slug", "terms");
    expect(removal).toBeNull();
    const last = (await storedVersions()).at(-1)?.version;

    expect((await save("")).error?.code).toBe(REFUSED);
    expect((await visitor.rpc("get_legal_page", { p_slug: "terms" })).data).toBeNull();
    expect(await publish(newText())).toBe(Number(last) + 1);
  });

  it("keeps one version when several admins publish over the same page at once", async () => {
    const before = await shownVersion();
    const texts = Array.from({ length: 8 }, newText);
    const seen = await currentDate();
    const results = await Promise.all(
      texts.map((text) =>
        service.rpc("upsert_legal_page", {
          p_slug: "terms",
          p_title: "Terms of Service",
          p_content_html: text,
          p_is_published: true,
          p_expected_updated_at: seen,
          p_actor_id: adminId,
        }),
      ),
    );
    expect(results.filter(({ error }) => error === null)).toHaveLength(1);
    expect(results.filter(({ error }) => error?.code === "40001")).toHaveLength(7);

    const added = (await storedVersions()).filter(({ version }) => version > before);
    const saved = texts[results.findIndex(({ error }) => error === null)];
    expect(added).toMatchObject([{ version: before + 1, content_html: saved }]);
    expect(await shownVersion()).toBe(before + 1);
  });

  it("does not change the date of the page when it stores the version", async () => {
    const { data } = await save(newText());
    const page = await visitor.rpc("get_legal_page", { p_slug: "terms" });
    expect(page.data.updated_at).toBe(data.updated_at);
  });

  describe("consent", () => {
    it("names the version that is published", async () => {
      const version = await shownVersion();
      expect((await accept(version)).error).toBeNull();
      expect(await consents()).toContainEqual({
        document_type: "terms_of_service",
        document_version: String(version),
      });
    });

    it("keeps one row per version, however many times it is accepted, even at once", async () => {
      const version = await shownVersion();
      const repeated = await Promise.all(Array.from({ length: 5 }, () => accept(version)));
      expect(repeated.map(({ error }) => error)).toEqual([null, null, null, null, null]);
      const rows = (await consents()).filter(
        ({ document_version }) => document_version === String(version),
      );
      expect(rows).toHaveLength(1);
    });

    it("records nothing when the page was published again between showing and accepting it", async () => {
      const shown = await shownVersion();
      await publish(newText());
      const before = await consents();
      expect((await accept(shown)).error?.code).toBe(REFUSED);
      expect(await consents()).toEqual(before);
    });

    it.each(["1.0", "0", "999999", "", "latest"])("refuses the version %j", async (version) => {
      expect((await accept(version)).error?.code).toBe(REFUSED);
    });

    it("counts for its own version and not for an older text with the same label", async () => {
      const isAccepted = async (version: number) => {
        const { data, error } = await admin.rpc("check_user_consent", {
          p_document_type: "terms_of_service",
          p_document_version: String(version),
        });
        expect(error).toBeNull();
        return data;
      };
      const version = await shownVersion();
      const { error } = await service.from("user_consents").insert({
        user_id: adminId,
        document_type: "terms_of_service",
        document_version: String(version),
        created_at: "2020-01-01T00:00:00Z",
      });
      expect(error).toBeNull();
      expect(await isAccepted(version)).toBe(false);

      expect((await accept(version)).error).toBeNull();
      expect(await isAccepted(version)).toBe(true);
    });

    it("is refused while the page is not published", async () => {
      const version = await shownVersion();
      expect((await save(newText(), { isPublished: false })).error).toBeNull();
      expect((await accept(version)).error?.code).toBe(REFUSED);
    });
  });

  describe("access", () => {
    const rewrite = { content_html: "<p>Rewritten</p>" };
    const forged = { slug: "terms", version: 999_999, title: "Forged", content_html: "<p>x</p>" };

    it.each(["signed out", "admin"])("lets no browser read or write them: %s", async (who) => {
      const client = who === "admin" ? admin : visitor;
      const versions = () => client.from("legal_page_versions");
      const before = await storedVersions();

      expect((await versions().select("id")).error?.code).toBe(DENIED);
      expect((await versions().insert(forged)).error?.code).toBe(DENIED);
      expect((await versions().update(rewrite).eq("slug", "terms")).error?.code).toBe(DENIED);
      expect((await versions().delete().eq("slug", "terms")).error?.code).toBe(DENIED);
      expect(await storedVersions()).toEqual(before);
    });

    it("lets the server read them and nothing else", async () => {
      const versions = () => service.from("legal_page_versions");
      expect((await versions().insert(forged)).error?.code).toBe(DENIED);
      expect((await versions().update(rewrite).eq("slug", "terms")).error?.code).toBe(DENIED);
      expect((await versions().delete().eq("slug", "terms")).error?.code).toBe(DENIED);
    });

    it.each([
      "UPDATE public.legal_page_versions SET content_html = '<p>Rewritten</p>'",
      "DELETE FROM public.legal_page_versions",
      "UPDATE public.legal_page_versions SET published_by = NULL WHERE published_by IS NOT NULL",
    ])("are append-only even for the owner of the table: %s", (sql) => {
      expect(() => runSqlLocally(sql)).toThrow(/is append-only/);
    });

    it("keeps the text and clears only the author when the author is deleted", async () => {
      const leavingId = await createAdmin(newClient(process.env.SUPABASE_PUBLISHABLE_KEY));
      const text = newText();
      const version = await publish(text, { actor: leavingId });
      await deleteTestUser(service, leavingId);
      expect((await storedVersions()).find((stored) => stored.version === version)).toEqual({
        version,
        title: "Terms of Service",
        content_html: text,
        published_by: null,
      });
      expect(await shownVersion()).toBe(version);
    });
  });
});
