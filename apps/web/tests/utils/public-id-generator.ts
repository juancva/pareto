import { runSqlLocally } from "./run-sql";

export const undone = (sql: string) =>
  JSON.parse(runSqlLocally(`\\set QUIET on\nbegin; ${sql}; rollback;`)) as Record<string, unknown>;

export const generatorAnswers = (body: string) => `
  create sequence identity_private.calls;
  create or replace function identity_private.new_public_id(p_type text) returns text
    language plpgsql set search_path = '' as $stub$
    declare v_call bigint := nextval('identity_private.calls');
    begin ${body} end $stub$`;

export const NO_GENERATOR = `
  create sequence identity_private.calls;
  select replace(pg_get_functiondef(oid), 'extensions.gen_random_bytes', 'extensions.missing_random_bytes') as body
  from pg_proc where oid = 'identity_private.new_public_id(text)'::regprocedure \\gset
  :body`;
