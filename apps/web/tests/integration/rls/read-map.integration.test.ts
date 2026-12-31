import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { READ_EXCEPTIONS } from "@repo/hooks/read-exceptions";
import { buildReadMap, type ClientFunctionScan } from "../../../../../scripts/read-map.mts";
import { deleteTestColleagues } from "@/tests/utils/delete-test-user";
import { ownOrganizationId } from "@/tests/utils/memberships";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { runSqlLocally } from "@/tests/utils/run-sql";
import { scanClientFunctions } from "@/tests/utils/scan-client-functions";
import { createSignedInPerson, setProfile } from "@/tests/utils/test-person";
import { serviceClient } from "@/tests/utils/suite-clients";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const functionNamed = (scan: ClientFunctionScan, name: string) => {
  const found = scan.functions.find((fn) => fn.name === name);
  if (!found) throw new Error(`the scan did not find ${name}`);
  return found;
};

const NEW_TABLE = `
  create table public.orders (id uuid);
  alter table public.orders enable row level security`;
const callable = (name: string, body: string, options = "stable security definer") => `
  create function public.${name}() returns json language sql ${options} set search_path = ''
    as $body$ ${body} $body$;
  grant execute on function public.${name}() to authenticated`;
const ORDERS = "select json_agg(o) from public.orders o";

describe.skipIf(!RUN)("the read map (integration)", () => {
  it("finds a new table read directly", () => {
    const scan = scanClientFunctions(`${NEW_TABLE}; ${callable("get_orders", ORDERS)}`);
    expect(functionNamed(scan, "get_orders").tables).toEqual(["public.orders"]);
  });

  it("finds it through a helper that clients cannot call", () => {
    const scan = scanClientFunctions(`${NEW_TABLE};
      create function identity_private.orders_json() returns json language sql stable
        set search_path = '' as $body$ ${ORDERS} $body$;
      ${callable("get_orders", "select identity_private.orders_json()")}`);
    expect(functionNamed(scan, "get_orders").tables).toEqual(["public.orders"]);
  });

  it("finds it through a view, and through a function that the view calls", () => {
    const scan = scanClientFunctions(`${NEW_TABLE};
      create table public.discounts (id uuid);
      create function public.discount_count() returns bigint language sql stable
        set search_path = '' as $body$ select count(*) from public.discounts $body$;
      create view public.order_list as select id, public.discount_count() from public.orders;
      ${callable("get_orders", "select json_agg(o) from public.order_list o")}`);
    expect(functionNamed(scan, "get_orders").tables).toEqual(["public.discounts", "public.orders"]);
  });

  it("finds a table that only an access policy reads, when the policy applies", () => {
    const policy = `${NEW_TABLE};
      create table public.blocks (id uuid);
      create policy visible on public.orders for select to authenticated
        using (id not in (select b.id from public.blocks b))`;
    const tablesWith = (options: string) =>
      functionNamed(
        scanClientFunctions(`${policy}; ${callable("get_orders", ORDERS, options)}`),
        "get_orders",
      ).tables;
    expect(tablesWith("stable security invoker")).toEqual(["public.blocks", "public.orders"]);
    expect(tablesWith("stable security definer")).toEqual(["public.orders"]);
  });

  it("finds a table in a body that Postgres already parsed", () => {
    const scan = scanClientFunctions(`${NEW_TABLE};
      create function public.get_orders() returns bigint language sql stable set search_path = ''
        begin atomic select count(*) from public.orders; end;
      grant execute on function public.get_orders() to anon`);
    expect(functionNamed(scan, "get_orders").tables).toEqual(["public.orders"]);
  });

  it("ignores a table named only in a comment, and keeps one named after a text with dashes", () => {
    const scan = scanClientFunctions(`${NEW_TABLE};
      ${callable("get_orders", "/* insert into public.profiles */ select json_agg('--'::text) from public.orders -- public.audit_logs\n")}`);
    expect(functionNamed(scan, "get_orders")).toMatchObject({
      tables: ["public.orders"],
      writes: false,
    });
  });

  it("finds as volatile exactly the functions that write, because a volatile read would spend the write limit of the person", () => {
    const misclassified = (scan: ClientFunctionScan) =>
      scan.functions.filter((fn) => fn.isVolatile !== fn.writes).map(({ name }) => name);
    expect(misclassified(scanClientFunctions())).toEqual([]);

    const withoutStable = `${NEW_TABLE}; ${callable("get_orders", ORDERS, "security definer")}`;
    expect(misclassified(scanClientFunctions(withoutStable))).toEqual(["get_orders"]);
  });

  it("keeps a volatile read as a read, and calls it a write once it logs", () => {
    const volatile = scanClientFunctions(`${NEW_TABLE};
      ${callable("get_orders", ORDERS, "volatile security definer")}`);
    expect(functionNamed(volatile, "get_orders")).toMatchObject({
      readsTables: true,
      writes: false,
    });

    const logging = scanClientFunctions(`${NEW_TABLE};
      create function public.note_view() returns void language sql set search_path = ''
        as $body$ insert into public.orders values (null) $body$;
      ${callable("get_orders", `select public.note_view(); ${ORDERS}`, "volatile security definer")}`);
    expect(functionNamed(logging, "get_orders").writes).toBe(true);
    expect(buildReadMap(logging, READ_EXCEPTIONS).reads).not.toHaveProperty("get_orders");
  });

  it.each([
    [
      "dynamic SQL",
      `create function public.get_orders() returns json language plpgsql stable set search_path = ''
        as $body$ declare r json; begin execute 'select 1' into r; return r; end $body$;
      grant execute on function public.get_orders() to authenticated`,
      "get_orders: public.get_orders() has dynamic SQL",
    ],
    [
      "dynamic SQL in a helper",
      `create function public.count_rows() returns json language plpgsql stable set search_path = ''
        as $body$ declare r json; begin execute 'select 1' into r; return r; end $body$;
      ${callable("get_orders", "select public.count_rows()")}`,
      "get_orders: public.count_rows() has dynamic SQL",
    ],
    [
      "a search path that is not empty",
      `${callable("get_orders", "select null::json")};
      alter function public.get_orders() set search_path = public`,
      "get_orders: public.get_orders() has a search path that is not empty",
    ],
    [
      "a helper without a search path",
      `create function public.count_rows() returns json language sql stable
        as $body$ select null::json $body$;
      ${callable("get_orders", "select public.count_rows()")}`,
      "get_orders: public.count_rows() has a search path that is not empty",
    ],
  ])("refuses %s and names the function", (_case, change, message) => {
    const scan = scanClientFunctions(change);
    expect(() => buildReadMap(scan, READ_EXCEPTIONS)).toThrow(message);
  });

  it.each([
    ["returns a boolean", "returns boolean", "select exists (select from public.orders)"],
    ["returns an id", "returns uuid", "select id from public.orders limit 1"],
  ])("refuses a new gate without an entry when it %s", (_case, returns, body) => {
    const scan = scanClientFunctions(`${NEW_TABLE};
      create function public.may_order() ${returns} language sql stable set search_path = ''
        as $body$ ${body} $body$;
      grant execute on function public.may_order() to authenticated`);
    expect(() => buildReadMap(scan, READ_EXCEPTIONS)).toThrow("may_order: ");
  });

  it("refuses a gate that returns rows to a policy", () => {
    const withoutMemberships = {
      ...READ_EXCEPTIONS,
      gates: READ_EXCEPTIONS.gates.filter((entry) => entry.function !== "my_memberships"),
    };
    const usedByPolicy = scanClientFunctions(`
      create table public.projects (organization_id uuid);
      create policy members on public.projects for select to authenticated
        using (organization_id in (select organization_id from public.my_memberships()))`);
    expect(() => buildReadMap(usedByPolicy, withoutMemberships)).toThrow("my_memberships: ");
  });

  it("fails when the function that resolves the session changes its signature", () => {
    expect(() =>
      scanClientFunctions(
        "alter function identity_private.session_actor(boolean) rename to caller",
      ),
    ).toThrow("session_actor");
  });

  describe("compared with the tables that Postgres locks", () => {
    const service = serviceClient();
    const userIds: string[] = [];
    const scan = RUN ? scanClientFunctions() : { sessionTables: [], functions: [] };
    const reads = scan.functions.filter((fn) => fn.readsTables && !fn.writes);
    let claims = "";
    let args: Record<string, string> = {};

    async function createPerson(name: string) {
      const person = await createSignedInPerson(service, `read-map-${name}`);
      userIds.push(person.id);
      return person;
    }

    beforeAll(async () => {
      const admin = await createPerson("admin");
      const inviter = await createPerson("inviter");
      await setProfile(service, admin.id, { app_role: "admin" });
      const invitation = await inviter.client.rpc("invite_to_organization", {
        p_org_id: await ownOrganizationId(inviter.client),
        p_email: admin.email,
        p_org_role: "member",
      });
      if (invitation.error) throw invitation.error;
      const emailKey = `read_map_${admin.id}`;
      const saved = await service.rpc("save_email_template_version", {
        p_template_key: emailKey,
        p_expected_version: 0,
        p_name: "Read map",
        p_content: null,
        p_actor_id: admin.id,
      });
      if (saved.error) throw saved.error;

      const organization = `'${await ownOrganizationId(admin.client)}'`;
      const { data } = await admin.client.auth.getSession();
      claims = Buffer.from(data.session!.access_token.split(".")[1]!, "base64url").toString();
      args = {
        check_user_consent: "'privacy', 1",
        find_my_organization: "'org_1111111111111111'",
        get_email_template_history: `'${emailKey}'`,
        get_email_template_version: `'${emailKey}', 1`,
        get_legal_page: "'terms'",
        get_my_invitation: `'${invitation.data.code}'`,
        get_organization_invitations: organization,
        get_organization_members: organization,
        is_org_admin: organization,
      };
    });

    afterAll(() => deleteTestColleagues(service, userIds));

    const askPostgres = (name: string) => `
      begin;
      \\o /dev/null
      select set_config('request.jwt.claims', $claims$${claims}$claims$, true),
             set_config('role', 'authenticated', true);
      select to_jsonb(result) from public.${name}(${args[name] ?? ""}) result;
      select set_config('role', 'postgres', true);
      \\o
      select json_build_object('name', '${name}', 'tables',
        coalesce(json_agg(distinct format('%s.%s', n.nspname, c.relname)), '[]'))
      from pg_locks l
      join pg_class c on c.oid = l.relation and c.relkind in ('r', 'p', 'm', 'f')
      join pg_namespace n on n.oid = c.relnamespace and n.nspname <> 'pg_catalog'
      where l.pid = pg_backend_pid();
      rollback;`;

    it("no read uses a table that the scan missed", () => {
      const answers = runSqlLocally(
        `\\set QUIET on\n${reads.map(({ name }) => askPostgres(name)).join("\n")}`,
      );
      const locked = new Map(
        answers.split("\n").map((line) => {
          const { name, tables } = JSON.parse(line) as { name: string; tables: string[] };
          return [name, tables];
        }),
      );
      const checked = reads.map(({ name, tables }) => {
        const known = [...tables, ...scan.sessionTables];
        const found = locked.get(name) ?? [];
        return {
          name,
          usesTables: found.length > 0,
          missed: found.filter((table) => !known.includes(table)),
        };
      });
      expect(checked).toEqual(reads.map(({ name }) => ({ name, usesTables: true, missed: [] })));
    });
  });
});
