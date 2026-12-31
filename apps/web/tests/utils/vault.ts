import { runSqlLocally } from "./run-sql";

const GATEWAY_INSIDE_DOCKER = "http://api.supabase.internal:8000";
const SECRET_NAMES = "('project_url', 'secret_key')";

type Secrets = Record<string, string | undefined>;

const quoted = (value = "") => `'${value.replaceAll("'", "''")}'`;

function setVaultSecrets(secrets: Secrets): void {
  const creations = Object.entries(secrets).map(
    ([name, value]) => `select vault.create_secret(${quoted(value)}, ${quoted(name)});`,
  );
  runSqlLocally(
    `begin; delete from vault.secrets where name in ${SECRET_NAMES}; ${creations.join(" ")} commit;`,
  );
}

function replaceVaultSecrets(secrets: Secrets): () => void {
  const found: Secrets = JSON.parse(
    runSqlLocally(
      `select coalesce(json_object_agg(name, decrypted_secret), '{}')
       from vault.decrypted_secrets where name in ${SECRET_NAMES}`,
    ),
  );
  setVaultSecrets(secrets);
  return () => setVaultSecrets(found);
}

export const letTheDatabaseCallEdgeFunctions = () =>
  replaceVaultSecrets({
    project_url: GATEWAY_INSIDE_DOCKER,
    secret_key: process.env.SUPABASE_SERVICE_ROLE_KEY,
  });

export async function whileTheVaultIsEmpty(attempt: () => Promise<void>): Promise<void> {
  const restore = replaceVaultSecrets({});
  try {
    await attempt();
  } finally {
    restore();
  }
}
