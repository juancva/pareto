// @vitest-environment node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { PASSWORD_RULES } from "@repo/validators";

const CONFIG = resolve(__dirname, "../../../../../supabase/config.toml");
const ONE_OF_EACH: Partial<Record<string, string[]>> = {
  "": [],
  letters_digits: ["a", "1"],
  lower_upper_letters_digits: ["a", "A", "1"],
  lower_upper_letters_digits_symbols: ["a", "A", "1", "!"],
};

it("asks for a password exactly as Supabase is configured", () => {
  const config = readFileSync(CONFIG, "utf8");
  const length = Number(/^minimum_password_length = (\d+)/m.exec(config)?.[1]);
  const required = ONE_OF_EACH[/^password_requirements = "(\w*)"/m.exec(config)?.[1] ?? "missing"];
  if (!required) throw new Error("Unknown password_requirements in supabase/config.toml");
  const unmetBy = (password: string) =>
    PASSWORD_RULES.filter(({ regex }) => !regex.test(password)).map(({ label }) => label);

  const shortest = required.join("").padEnd(length, required[0] ?? "a");
  expect(unmetBy(shortest)).toEqual([]);
  expect(unmetBy(shortest.slice(0, -1))).toEqual([`At least ${length} characters`]);
  for (const kind of required) {
    const other = required.find((candidate) => candidate !== kind) ?? "";
    expect(unmetBy(shortest.replaceAll(kind, other))).toHaveLength(1);
  }
  expect(PASSWORD_RULES).toHaveLength(required.length + 1);
});
