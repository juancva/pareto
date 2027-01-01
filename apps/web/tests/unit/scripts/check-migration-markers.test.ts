// @vitest-environment node
import { describe, expect, it } from "vitest";

import {
  addDeployed,
  findChangedSinceDeploy,
  findFutureDates,
  findMissingMarkers,
} from "../../../../../scripts/check-migration-markers.mjs";

const OLD = {
  name: "20260101000000_baseline.sql",
  sql: 'CREATE OR REPLACE FUNCTION "public"."greet"("p" "text") RETURNS text AS $$ $$;\nCREATE VIEW public.people AS SELECT 1;',
};
const NEWER = {
  name: "20260601000000_greeting.sql",
  sql: "-- replaces greet from 20260101000000_baseline.sql\ncreate or replace function public.greet(p text) returns text as $$ $$;",
};
const migration = (sql: string) => ({ name: "20270101000000_change.sql", sql });
const redefineGreet = "CREATE OR REPLACE FUNCTION public.greet(p text) RETURNS text AS $$ $$;";

describe("findMissingMarkers", () => {
  it("rejects a redefined function without a marker and names the newest definition", () => {
    expect(findMissingMarkers([OLD, NEWER, migration(redefineGreet)])).toEqual([
      {
        file: "20270101000000_change.sql",
        marker: "-- replaces greet from 20260601000000_greeting.sql",
      },
    ]);
  });

  it("accepts the marker that names the newest earlier definition", () => {
    const sql = `-- replaces greet from 20260601000000_greeting.sql\n${redefineGreet}`;
    expect(findMissingMarkers([OLD, NEWER, migration(sql)])).toEqual([]);
  });

  it("rejects a marker that names an older definition", () => {
    const sql = `-- replaces greet from 20260101000000_baseline.sql\n${redefineGreet}`;
    expect(findMissingMarkers([OLD, NEWER, migration(sql)])).toHaveLength(1);
  });

  it("rejects a view, and a function dropped and created again", () => {
    const view = migration("CREATE OR REPLACE VIEW public.people AS SELECT 2;");
    const dropped = migration(
      "DROP FUNCTION public.greet(text);\nCREATE FUNCTION public.greet() RETURNS int AS $$ $$;",
    );
    expect(findMissingMarkers([OLD, view])).toHaveLength(1);
    expect(findMissingMarkers([OLD, dropped])).toHaveLength(1);
  });

  it("treats a name without a schema as public", () => {
    const sql = "CREATE OR REPLACE FUNCTION greet(p text) RETURNS text AS $$ $$;";
    expect(findMissingMarkers([OLD, migration(sql)])).toHaveLength(1);
  });

  it("ignores new objects", () => {
    const fresh = migration("CREATE FUNCTION public.brand_new() RETURNS int AS $$ $$;");
    expect(findMissingMarkers([OLD, NEWER, fresh])).toEqual([]);
  });

  it("uses the file name order, whatever order it receives", () => {
    expect(findMissingMarkers([migration(redefineGreet), NEWER, OLD])).toHaveLength(1);
  });
});

describe("findFutureDates", () => {
  it("rejects only a migration dated after the current time", () => {
    const names = [
      "20261224043231_past.sql",
      "20261224050000_now.sql",
      "20261225110000_future.sql",
    ];
    expect(findFutureDates(names, new Date("2026-12-24T05:00:00Z"))).toEqual([
      "20261225110000_future.sql",
    ]);
  });
});

describe("findChangedSinceDeploy", () => {
  const deployed = addDeployed([OLD, NEWER], {});

  it("accepts the same files, and new ones that no hosted project ran", () => {
    expect(findChangedSinceDeploy([OLD, NEWER, migration("select 1;")], deployed)).toEqual([]);
  });

  it("rejects a deployed migration that was edited, renamed or deleted", () => {
    const edited = { ...OLD, sql: `${OLD.sql}\n` };
    const renamed = { ...OLD, name: "20260101000000_start.sql" };
    for (const files of [[edited, NEWER], [renamed, NEWER], [NEWER]]) {
      expect(findChangedSinceDeploy(files, deployed)).toEqual([OLD.name]);
    }
  });

  it("does not forgive an edit when another deploy follows it", () => {
    const edited = { ...OLD, sql: "select 2;" };
    const next = migration("select 1;");
    const files = [edited, NEWER, next];
    const afterNextDeploy = addDeployed(files, deployed);
    expect(Object.keys(afterNextDeploy)).toContain(next.name);
    expect(findChangedSinceDeploy(files, afterNextDeploy)).toEqual([OLD.name]);
  });
});
