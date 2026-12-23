// @vitest-environment node

import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import "../../utils/request-without-session";
import { NOTIFICATION_FLAG_KEYS } from "@repo/types";

const REPO_ROOT = join(__dirname, "../../../../..");

type Access = { validInput: unknown } | { publicBecause: string };

const ACCESS: Record<string, Access> = {
  "apps/web/lib/actions/admin/upsert-legal-page.ts upsertLegalPageAction": {
    validInput: { slug: "terms", title: "Terms", contentHtml: "<p>Text</p>", isPublished: true },
  },
  "apps/web/lib/actions/app-settings.ts upsertAppSettingAction": {
    validInput: { key: "app_name", value: "Acme" },
  },
  "apps/web/lib/actions/notification-flags.ts updateNotificationFlagAction": {
    validInput: { key: NOTIFICATION_FLAG_KEYS[0], value: true },
  },
  "apps/web/lib/admin/server-actions.ts changeUserEmailAction": {
    validInput: {
      userId: "00000000-0000-4000-8000-000000000001",
      newEmail: "new@example.com",
      expectedUpdatedAt: "2026-01-01T00:00:00Z",
    },
  },
  "apps/web/lib/admin/server-actions.ts generateRecoveryLinkAction": {
    validInput: { email: "member@example.com" },
  },
  "apps/web/lib/admin/server-actions.ts sendPasswordResetEmailAction": {
    validInput: { email: "member@example.com" },
  },
  "apps/web/lib/auth/check-shown-terms.ts checkShownTerms": {
    publicBecause:
      "sign-up asks before a session exists, and it only says whether the terms shown are current",
  },
  "apps/web/lib/auth/confirm-action.ts confirmEmailLinkAction": {
    publicBecause: "the token of the emailed link is the proof",
  },
  "apps/web/lib/auth/server-actions.ts logAuthEvent": {
    publicBecause: "it answers nothing, and it records nothing without a session",
  },
  "apps/web/lib/auth/server-actions.ts recordConsent": {
    validInput: undefined,
  },
};

type Action = (input: unknown) => Promise<unknown>;

const directives = execFileSync(
  "git",
  [
    "grep",
    "--untracked",
    "-nE",
    `(^|[{;])[[:space:]]*["']use server["'][[:space:]]*([;}]|$)`,
    "--",
    "apps",
    "packages",
  ],
  { cwd: REPO_ROOT, encoding: "utf8" },
)
  .split("\n")
  .filter((line) => /^[^:]+\.[jt]sx?:/.test(line));

const startsItsFile = (line: string) => /^[^:]+:\d+:["']/.test(line);
const files = directives.filter(startsItsFile).map((line) => line.slice(0, line.indexOf(":")));

const actions = new Map<string, Action>();
for (const file of files) {
  const exported: Record<string, Action> = await import(join(REPO_ROOT, file));
  for (const [name, action] of Object.entries(exported)) actions.set(`${file} ${name}`, action);
}

const protectedActions = Object.entries(ACCESS).flatMap(([name, access]) =>
  "validInput" in access ? [[name, access.validInput] as const] : [],
);

describe("access to Server Actions", () => {
  const request = vi.fn();

  beforeEach(() => {
    request.mockReset().mockRejectedValue(new Error("no network in this test"));
    vi.stubGlobal("fetch", request);
  });

  it("finds the Server Actions", () => {
    expect([...actions.keys()]).toContain("apps/web/lib/auth/server-actions.ts recordConsent");
  });

  it("finds no action written inside a function, because this test cannot call it", () => {
    expect(
      directives.filter((line) => !startsItsFile(line)),
      'Move this action to its own file that starts with "use server", and add it to ACCESS.',
    ).toEqual([]);
  });

  it("marks each one public or protected, because any browser can call it", () => {
    expect(
      [...actions.keys()].filter((name) => !(name in ACCESS)),
      'Any browser can call these exports of a "use server" file. A helper: stop exporting it, or move it to a file without "use server". An action: add it to ACCESS, as protected with a valid input, or with publicBecause and the reason it needs no session.',
    ).toEqual([]);
  });

  it("keeps no mark for an action that is gone", () => {
    expect(Object.keys(ACCESS).filter((name) => !actions.has(name))).toEqual([]);
  });

  it.each(protectedActions)(
    "%s refuses a valid input without a session, before any request",
    async (name, input) => {
      const result = await actions.get(name)?.(input);
      expect(result).toEqual({ data: null, error: { code: "auth_required" } });
      expect(request).not.toHaveBeenCalled();
    },
  );
});
