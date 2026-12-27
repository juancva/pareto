import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";

const dir = mkdtempSync(join(tmpdir(), "identity-cutover-"));
const project = `cutover-${randomUUID().slice(0, 12)}`;
const local = join(dir, "supabase");
const migrations = join(local, "migrations");
mkdirSync(migrations, { recursive: true });
const config = join(local, "config.toml");
const template = readFileSync("supabase/config.toml", "utf8");
writeFileSync(
  config,
  template
    .replace(/^project_id = .+$/m, `project_id = "${project}"`)
    .replace("[local_smtp]\nenabled = true", "[local_smtp]\nenabled = false")
    .replace("[db.seed]\nenabled = true", "[db.seed]\nenabled = false")
    .replace("[auth.hook.send_email]\nenabled = true", "[auth.hook.send_email]\nenabled = false"),
);
execFileSync("bash", [
  "-c",
  'source scripts/local-ports.sh; shift_config_ports "$1" 231',
  "bash",
  config,
]);
cpSync("supabase/storage", join(local, "storage"), { recursive: true });
const stage = (name) => cpSync(`supabase/migrations/${name}`, join(migrations, name));
for (const name of readdirSync("supabase/migrations")) {
  if (name.endsWith(".sql") && name < "20261227035000") stage(name);
}
const cli = (...args) => spawnSync("supabase", ["--workdir", dir, ...args], { encoding: "utf8" });
const check = ({ status, stderr, stdout }) => {
  if (status && stdout.startsWith("{")) throw new Error(JSON.parse(stdout).error?.message);
  assert.equal(status, 0, stderr);
  return stdout;
};

try {
  check(cli("start", "-x", "studio,edge-runtime,logflare,vector,postgres-meta"));
  const { API_URL, PUBLISHABLE_KEY } = JSON.parse(check(cli("status", "-o", "json")));
  assert.equal(new URL(API_URL).hostname, "127.0.0.1");
  const auth = createClient(API_URL, PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await auth.auth.signUp({
    email: `cutover-${randomUUID()}@example.com`,
    password: `Ab1!${randomUUID()}`,
  });
  assert.ifError(error);
  const token = data.session.access_token;
  const actor = data.user.id;
  const client = createClient(API_URL, PUBLISHABLE_KEY, { accessToken: async () => token });
  const { data: org } = await client.rpc("open_my_organization").throwOnError();
  assert.ok(org);
  async function verify(name) {
    const profile = await client.rpc("get_my_profile").throwOnError();
    assert.equal(profile.data.id, actor);
    await client.rpc("update_organization_name", { p_org_id: org, p_name: name }).throwOnError();
    const rows = await client.from("organizations").select("id,name").eq("id", org).throwOnError();
    assert.deepEqual(rows.data, [{ id: org, name }]);
  }
  stage("20261227035000_record_external_login_bindings.sql");
  check(cli("migration", "up", "--local"));
  await verify("After expansion alone");
  stage("20261227035001_resolve_the_app_actor.sql");
  const refused = cli("migration", "up", "--local");
  assert.notEqual(refused.status, 0);
  assert.match(refused.stderr + refused.stdout, /Register the exact Supabase token issuer/);
  await verify("After refused cutover");
  execFileSync(
    "docker",
    [
      "exec",
      "-i",
      `supabase_db_${project}`,
      "psql",
      "-U",
      "postgres",
      "-v",
      "ON_ERROR_STOP=1",
      "-v",
      `issuer=${API_URL}/auth/v1`,
    ],
    { input: "SELECT identity_private.set_supabase_issuer(:'issuer');\n" },
  );
  check(cli("migration", "up", "--local"));
  await verify("After applied cutover");
  const resolved = await client.rpc("get_my_actor_id").throwOnError();
  assert.equal(resolved.data, actor);
  console.log(
    "The original signed session retained its profile and organization access through refusal and cutover.",
  );
} finally {
  check(cli("stop", "--project-id", project));
}
