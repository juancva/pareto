// @vitest-environment node
import { describe, expect, it } from "vitest";

import {
  checkDocWords,
  checkSqlComments,
  findSqlComments,
} from "../../../../../scripts/check-prose.mjs";

describe("findSqlComments", () => {
  it.each([
    ["a line comment", "SELECT 1;\n-- why\nSELECT 2;", [2]],
    ["a comment after code", "SELECT 1; -- why", [1]],
    ["a block comment", "SELECT 1;\n/* why\nmore */", [2]],
    ["COMMENT ON in any case", "comment on table public.a is 'why';", [1]],
    ["a comment inside a function body", "AS $$\nBEGIN\n  -- why\nEND;\n$$;", [3]],
    ["a comment after an escaped quote", "SELECT 'it''s', E'it\\'s'; -- why", [1]],
    ["a comment in a DO block", "DO $$ BEGIN\n-- why\nEND $$;", [2]],
    ["a comment after text between $ tags", "SELECT $a$it's$a$; -- why\nSELECT 'x';", [1]],
    ["a marker with extra words", "-- replaces greet from 20260101000000_a.sql because", [1]],
  ])("finds %s", (_, sql, lines) => {
    expect(findSqlComments(sql)).toEqual(lines);
  });

  it.each([
    ["the marker of a redefinition", "-- replaces greet from 20260101000000_a.sql\nSELECT 1;"],
    ["dashes and slashes inside a string", "SELECT 'a -- b', '/* c */', \"d -- e\";"],
    [
      "a regular expression between $re$ tags",
      "SELECT regexp_replace(a, $re$'|--[^\\n]*|/\\*$re$, '');",
    ],
    ["dashes in text between $ tags", "INSERT INTO a VALUES ($terms$<p>a -- b</p>$terms$);"],
    ["a table named comment", "SELECT 1 FROM a JOIN public.comment ON comment.a_id = a.id;"],
    ["COMMENT ON inside a string", "SELECT 'COMMENT ON TABLE a';"],
  ])("ignores %s", (_, sql) => {
    expect(findSqlComments(sql)).toEqual([]);
  });
});

describe("checkSqlComments", () => {
  const files = [{ name: "a.sql", text: "-- why" }];

  it("accepts exactly the approved count", () => {
    expect(checkSqlComments(files, { "a.sql": 1 })).toEqual([]);
  });

  it("rejects a new comment, a stale count and an approved file that is gone", () => {
    expect(checkSqlComments(files, {})).toHaveLength(1);
    expect(checkSqlComments(files, { "a.sql": 2 })).toHaveLength(1);
    expect(checkSqlComments(files, { "a.sql": 1, "b.sql": 1 })).toHaveLength(1);
  });
});

describe("checkDocWords", () => {
  const docs = [
    { name: "a.md", text: "|one|two|\n|---|---|" },
    { name: "b.md", text: "- three" },
  ];

  it("adds the words of all docs, without the marks of Markdown", () => {
    expect(checkDocWords(docs, 3)).toEqual([]);
    expect(checkDocWords(docs, 2)[0]).toContain("have 3 words and the limit is 2");
  });
});
