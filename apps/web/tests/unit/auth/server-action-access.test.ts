// @vitest-environment node

import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NOTIFICATION_FLAG_KEYS } from "@repo/types";

const REPO_ROOT = join(__dirname, "../../../../..");

type Access = { protected: true; validInput: unknown } | { publicBecause: string };

const ACCESS: Record<string, Access> = {
  "apps/web/lib/actions/admin/upsert-legal-page.ts upsertLegalPageAction": {
    protected: true,
    validInput: { slug: "terms", title: "Terms", contentHtml: "<p>Text</p>", isPublished: true },
  },
  "apps/web/lib/actions/app-settings.ts upsertAppSettingAction": {
    protected: true,
    validInput: { key: "app_name", value: "Acme" },
  },
  "apps/web/lib/actions/notification-flags.ts updateNotificationFlagAction": {
    protected: true,
    validInput: { key: NOTIFICATION_FLAG_KEYS[0], value: true },
  },
  "apps/web/lib/admin/server-actions.ts changeUserEmailAction": {
    protected: true,
    validInput: {
      userId: "00000000-0000-4000-8000-000000000001",
      newEmail: "new@example.com",
      expectedUpdatedAt: "2026-01-01T00:00:00Z",
    },
  },
  "apps/web/lib/admin/server-actions.ts generateRecoveryLinkAction": {
    protected: true,
    validInput: { email: "member@example.com" },
  },
  "apps/web/lib/admin/server-actions.ts sendPasswordResetEmailAction": {
    protected: true,
    validInput: { email: "member@example.com" },
  },
  "apps/web/lib/auth/confirm-action.ts confirmEmailLinkAction": {
    publicBecause: "the token of the emailed link is the proof",
  },
  "apps/web/lib/auth/server-actions.ts logAuthEvent": {
    publicBecause: "it answers nothing, and it records nothing without a session",
  },
  "apps/web/lib/auth/server-actions.ts recordConsent": {
    protected: true,
    validInput: undefined,
  },
};

vi.mock("next/headers", () => ({
  cookies: async () => ({ getAll: () => [], get: () => undefined, set: () => undefined }),
  headers: async () => new Headers(),
}));

vi.hoisted(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://supabase.test");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "publishable");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "http://localhost:3000");
});

type Action = (input: unknown) => Promise<unknown>;

const files = execFileSync(
  "git",
  ["grep", "--untracked", "-lE", `^["']use server["']`, "--", "apps", "packages"],
  { cwd: REPO_ROOT, encoding: "utf8" },
)
  .split("\n")
  .filter((file) => /\.[jt]sx?$/.test(file));

const actions = new Map<string, Action>();
for (const file of files) {
  const exported: Record<string, Action> = await import(join(REPO_ROOT, file));
  for (const [name, action] of Object.entries(exported)) actions.set(`${file} ${name}`, action);
}

const protectedActions = Object.entries(ACCESS).flatMap(([name, access]) =>
  "protected" in access ? [[name, access.validInput] as const] : [],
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
