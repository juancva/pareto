import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";

const FIRST_NEW_MIGRATION = "20261228090106";
const LAST_NEW_MIGRATION = "20261228092500";
const SYNTHETIC_USERS = 1500;
const SYNTHETIC_ORGANIZATIONS = 700;
const PASSWORD = `Ab1!${randomUUID()}`;

const dir = mkdtempSync(join(tmpdir(), "public-id-rollout-"));
const project = `rollout-${randomUUID().slice(0, 12)}`;
const local = join(dir, "supabase");
const migrations = join(local, "migrations");
const started = Date.now();
const passed = [];
const prove = (fact) => {
  passed.push(fact);
  console.log(`${((Date.now() - started) / 1000).toFixed(0).padStart(4)}s  ${fact}`);
};

function writeProject() {
  mkdirSync(migrations, { recursive: true });
  const config = join(local, "config.toml");
  writeFileSync(
    config,
    readFileSync("supabase/config.toml", "utf8")
      .replace(/^project_id = .+$/m, `project_id = "${project}"`)
      .replace("[local_smtp]\nenabled = true", "[local_smtp]\nenabled = false")
      .replace("[db.seed]\nenabled = true", "[db.seed]\nenabled = false")
      .replace("[auth.hook.send_email]\nenabled = true", "[auth.hook.send_email]\nenabled = false"),
  );
  execFileSync("bash", [
    "-c",
    'source scripts/local-ports.sh; shift_config_ports "$1" 233',
    "bash",
    config,
  ]);
  cpSync("supabase/storage", join(local, "storage"), { recursive: true });
}

const allMigrations = readdirSync("supabase/migrations").filter((name) => name.endsWith(".sql"));
const stage = (name) => cpSync(`supabase/migrations/${name}`, join(migrations, name));

function cli(...args) {
  const { status, stderr, stdout } = spawnSync("supabase", ["--workdir", dir, ...args], {
    encoding: "utf8",
  });
  assert.equal(status, 0, stderr || stdout);
  return stdout;
}

const PSQL = ["exec", "-i", `supabase_db_${project}`, "psql", "-U", "postgres", "-qtA"];
const sql = (statement) =>
  execFileSync("docker", [...PSQL, "-v", "ON_ERROR_STOP=1"], {
    input: statement,
    encoding: "utf8",
    timeout: 60_000,
    stdio: "pipe",
  }).trim();
const json = (query) => JSON.parse(sql(query));

function holdOpen(statement) {
  const session = spawn("docker", [...PSQL, "-v", "ON_ERROR_STOP=1"]);
  let output = "";
  session.stdout.on("data", (chunk) => (output += chunk));
  session.stderr.on("data", (chunk) => (output += chunk));
  const closed = new Promise((resolve) => session.on("close", resolve));
  session.stdin.write(`begin; ${statement};\n\\echo held\n`);
  return {
    held: async () => {
      const deadline = Date.now() + 15_000;
      while (!output.includes("held")) {
        assert.ok(Date.now() < deadline && session.exitCode === null, output);
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
    },
    finish: async () => {
      session.stdin.end("commit;\n");
      assert.equal(await closed, 0, output);
    },
  };
}

const SNAPSHOT = `select json_build_object(
  'profiles', (select md5(string_agg((to_jsonb(p) - 'public_id')::text, '' order by p.id)) from public.profiles p),
  'organizations', (select md5(string_agg((to_jsonb(o) - 'public_id')::text, '' order by o.id)) from public.organizations o),
  'members', (select md5(string_agg(to_jsonb(m)::text, '' order by m.id)) from public.organization_members m),
  'logins', (select md5(string_agg(to_jsonb(l)::text, '' order by to_jsonb(l)::text)) from identity_private.logins l),
  'audit', (select md5(string_agg(to_jsonb(a)::text, '' order by a.id)) from public.audit_logs a),
  'policies', (select md5(string_agg(to_jsonb(x)::text, '' order by to_jsonb(x)::text)) from pg_policies x))`;
const snapshot = () => json(SNAPSHOT);
const notices = () => Number(sql("select count(*) from realtime.messages"));
const missing = () =>
  json("select to_json(missing) from identity_private.count_missing_public_ids() missing");
const aliases = () =>
  json(`select coalesce(json_object_agg(id, public_id), '{}') from (
    select id, public_id from public.profiles where public_id is not null
    union all select id, public_id from public.organizations where public_id is not null) named`);
const setOutput = (output) => sql(`select from identity_private.set_public_id_output('${output}')`);
const fill = (kind, batch) =>
  Number(sql(`select identity_private.fill_${kind}_public_ids(${batch})`));

function fillEverything() {
  let filled = 0;
  for (const kind of ["organization", "profile"]) {
    for (let n = fill(kind, 500); n > 0; n = fill(kind, 500)) filled += n;
  }
  return filled;
}

function newClient({ API_URL, PUBLISHABLE_KEY }) {
  return createClient(API_URL, PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function signUp(address, name) {
  const client = newClient(address);
  const { data, error } = await client.auth.signUp({
    email: `${name}-${randomUUID()}@example.com`,
    password: PASSWORD,
  });
  assert.ifError(error);
  assert.ok(data.session, "the local project signs people in at once");
  return { id: data.user.id, email: data.user.email, client };
}

async function firstVisit({ client }) {
  const { data } = await client.rpc("open_my_organization").throwOnError();
  assert.ok(data);
  return data;
}

const rename = ({ client }, organizationId, name) =>
  client.rpc("update_organization_name", { p_org_id: organizationId, p_name: name }).throwOnError();

async function hear(person, topic) {
  await person.client.realtime.setAuth();
  const heard = [];
  const channel = person.client.channel(topic, { config: { private: true } });
  channel.on("broadcast", { event: "table_changed" }, ({ payload }) => heard.push(payload.table));
  const status = await new Promise((resolve) =>
    channel.subscribe((answer) => {
      if (answer !== "CLOSED") resolve(answer);
    }),
  );
  return { heard, status };
}

async function hears(listener, table) {
  const deadline = Date.now() + 10_000;
  while (!listener.heard.includes(table)) {
    assert.ok(Date.now() < deadline, `no notice about ${table} arrived`);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  listener.heard.length = 0;
}

function populate() {
  sql(`
    insert into auth.users (id, email, aud, role, email_confirmed_at, instance_id)
    select gen_random_uuid(), 'synthetic-' || n || '@example.com', 'authenticated', 'authenticated', now(),
      '00000000-0000-0000-0000-000000000000'
    from generate_series(1, ${SYNTHETIC_USERS}) n;
    insert into public.organizations (id, name)
    select gen_random_uuid(), 'Synthetic ' || n from generate_series(1, ${SYNTHETIC_ORGANIZATIONS}) n;
    insert into public.organization_members (organization_id, user_id, org_role)
    select o.id, p.id, 'owner'
    from (select id, row_number() over (order by id) n from public.organizations where name like 'Synthetic %') o
    join (select id, row_number() over (order by id) n from public.profiles where email like 'synthetic-%') p using (n)`);
}

async function expand(address, ada, organizationId) {
  const added = allMigrations.filter(
    (name) => name.slice(0, 14) >= FIRST_NEW_MIGRATION && name.slice(0, 14) <= LAST_NEW_MIGRATION,
  );
  for (const name of added) {
    const before = snapshot();
    const noticesBefore = notices();
    stage(name);
    cli("migration", "up", "--local");
    assert.equal(notices(), noticesBefore);
    assert.deepEqual(snapshot(), before);

    await rename(ada, organizationId, `Renamed by an old session after ${name.slice(0, 14)}`);
    await firstVisit(await signUp(address, "between-migrations"));
  }
  prove(
    `None of the ${added.length} migrations changed a row, login, role, audit entry or policy, or sent a notice.`,
  );
  const mine = await ada.client.rpc("get_my_organizations").throwOnError();
  assert.equal(mine.data.find(({ id }) => id === organizationId).public_id, null);
  prove("Between them, an old session kept writing and new people kept signing up.");
}

async function repairInBatches({ ada, stranger, organizationId }) {
  const own = await hear(ada, `user:${ada.id}:profile`);
  const foreign = await hear(stranger, `user:${ada.id}:profile`);
  assert.equal(own.status, "SUBSCRIBED");
  assert.equal(foreign.status, "CHANNEL_ERROR");

  const edit = async (moment) => {
    await rename(ada, organizationId, `Renamed ${moment}`);
    await hears(own, "organizations");
    sql(`update public.profiles set first_name = 'Ada ${moment}' where id = '${ada.id}'`);
    await hears(own, "profiles");
    assert.deepEqual(foreign.heard, []);
  };

  let before = snapshot();
  let noticesBefore = notices();
  assert.equal(fill("profile", 400), 400);
  assert.equal(fill("organization", 200), 200);
  const firstBatch = aliases();
  assert.deepEqual(snapshot(), before);
  assert.equal(notices(), noticesBefore);
  assert.deepEqual(own.heard, []);
  await edit("between two batches");
  prove("Between two batches, a rename and a profile edit reach their reader and no stranger.");

  before = snapshot();
  noticesBefore = notices();
  assert.throws(() =>
    sql(`do $$ begin
      perform identity_private.fill_profile_public_ids(300);
      raise exception 'the operator lost the connection';
    end $$`),
  );
  assert.deepEqual(aliases(), firstBatch);
  prove("A batch that fails halfway leaves the earlier batches and nothing of its own.");

  const left = missing();
  assert.equal(fillEverything(), left.organizations + left.profiles);
  assert.equal(fillEverything(), 0);
  assert.deepEqual(missing(), { organizations: 0, profiles: 0 });
  const everyone = aliases();
  for (const [id, alias] of Object.entries(firstBatch)) assert.equal(everyone[id], alias);
  assert.equal(new Set(Object.values(everyone)).size, Object.keys(everyone).length);
  assert.deepEqual(snapshot(), before);
  assert.equal(notices(), noticesBefore);
  assert.deepEqual(own.heard, []);
  prove(
    `The repair resumed twice, gave ${Object.keys(everyone).length} different IDs, touched nothing else and sent 0 notices.`,
  );

  await edit("after the repair");
  prove("They still do after the repair.");
}

const actAs = ({ client }) =>
  client.auth.getSession().then(({ data }) => {
    const claims = data.session.access_token.split(".")[1];
    const decoded = Buffer.from(claims, "base64url").toString("utf8").replaceAll("'", "''");
    return `select set_config('request.jwt.claims', '${decoded}', true); set local role authenticated`;
  });

async function lateCommits(address) {
  const late = await signUp(address, "late");
  sql("select from identity_private.set_public_id_generation(false)");
  const heldSignUp = holdOpen(`insert into auth.users (id, email, aud, role, email_confirmed_at)
    values (gen_random_uuid(), 'held-${randomUUID()}@example.com', 'authenticated', 'authenticated', now())`);
  const heldVisit = holdOpen(`${await actAs(late)}; select public.open_my_organization()`);
  await Promise.all([heldSignUp.held(), heldVisit.held()]);
  sql("select from identity_private.set_public_id_generation(true)");

  const checkedAt = Date.now();
  assert.deepEqual(missing(), { organizations: 0, profiles: 0 });
  setOutput("compact");
  setOutput("uuid");
  assert.ok(Date.now() - checkedAt < 5_000);
  prove("The check, the activation and the rollback do not wait for an open sign-up and visit.");

  await Promise.all([heldSignUp.finish(), heldVisit.finish()]);
  assert.deepEqual(missing(), { organizations: 1, profiles: 1 });
  const lateOrganization = await firstVisit(late);
  const found = await late.client
    .rpc("find_my_organization", { p_id: lateOrganization })
    .throwOnError();
  assert.deepEqual(found.data, { id: lateOrganization, public_id: null });
  prove("What they commit late works by UUID, with one row each and no short ID yet.");

  assert.throws(() => setOutput("compact"), /have no short ID yet/);
  const before = aliases();
  assert.equal(fillEverything(), 2);
  const after = aliases();
  for (const [id, alias] of Object.entries(before)) assert.equal(after[id], alias);
  setOutput("compact");
  prove("A new gap refuses the activation until the repair fills it, without changing another ID.");
}

async function savedOnceWithout(address, reason) {
  const startedAt = sql("select now()");
  const newcomer = await signUp(address, "outage");
  const organization = await firstVisit(newcomer);
  assert.equal(await firstVisit(newcomer), organization);
  const saved = json(`select json_build_object(
    'profiles', (select count(*) from public.profiles where id = '${newcomer.id}' and public_id is null),
    'organizations', (select count(*) from public.organization_members m
                      join public.organizations o on o.id = m.organization_id and o.public_id is null
                      where m.user_id = '${newcomer.id}'),
    'reports', (select count(*) from public.system_logs
                where source = 'trigger.set_public_id' and context->>'reason' = '${reason}'
                  and created_at >= '${startedAt}'),
    'personal', (select count(*) from public.system_logs
                 where source = 'trigger.set_public_id' and (message || context::text) like '%@%'))`);
  assert.deepEqual(saved, { profiles: 1, organizations: 1, reports: 2, personal: 0 });
}

async function outages({ address, ada, stranger, organizationId }) {
  const issued = aliases()[organizationId];
  const generator = sql(
    "select pg_get_functiondef('identity_private.new_public_id(text)'::regprocedure)",
  );
  const outage = generator.replace(
    "extensions.gen_random_bytes",
    "extensions.missing_random_bytes",
  );
  const collision = `create or replace function identity_private.new_public_id(p_type text)
    returns text language sql set search_path = ''
    as $$ select public_id from identity_private.issued_public_ids where public_id like p_type || '%' limit 1 $$`;
  for (const output of ["compact", "uuid"]) {
    setOutput(output);
    sql(outage);
    await savedOnceWithout(address, "generator_unavailable");
    sql(collision);
    await savedOnceWithout(address, "five_collisions");
    sql(generator);
    if (output === "compact") assert.equal(fillEverything(), 4);
  }
  sql(outage);
  prove("In both outputs, an outage or five collisions save a sign-up and a visit once, reported.");

  const lookUp = async (person) => {
    const { data } = await person.client
      .rpc("find_my_organization", { p_public_id: issued })
      .throwOnError();
    return data;
  };
  assert.deepEqual(await lookUp(ada), { id: organizationId, public_id: issued });
  assert.equal(await lookUp(stranger), null);
  prove("A short link from before the rollback still opens for its member, and only for them.");

  assert.throws(() => setOutput("compact"), /have no short ID yet/);
  sql(generator);
  assert.equal(fillEverything(), 4);
  setOutput("compact");
  setOutput("prefixed_uuid");
  assert.equal(aliases()[organizationId], issued);
  prove("With the generator back, the repair closes the gap and the output changes both ways.");
}

writeProject();
for (const name of allMigrations) if (name.slice(0, 14) < FIRST_NEW_MIGRATION) stage(name);

try {
  cli("start", "-x", "studio,edge-runtime,logflare,vector,postgres-meta");
  const address = JSON.parse(cli("status", "-o", "json"));
  assert.equal(new URL(address.API_URL).hostname, "127.0.0.1");
  const ada = await signUp(address, "ada");
  const stranger = await signUp(address, "stranger");
  const organizationId = await firstVisit(ada);
  await firstVisit(stranger);
  populate();
  prove(`The previous schema holds ${SYNTHETIC_USERS} Users and their Organizations.`);

  await expand(address, ada, organizationId);
  await repairInBatches({ ada, stranger, organizationId });
  await lateCommits(address);
  await outages({ address, ada, stranger, organizationId });
  console.log(`${passed.length} facts proved on an isolated local database.`);
} finally {
  cli("stop", "--no-backup", "--project-id", project);
}
process.exit();
