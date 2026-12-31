import { beforeAll, describe, expect, it } from "vitest";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { scanClientFunctions } from "@/tests/utils/scan-client-functions";
import { VIEWER_CASES } from "@/tests/utils/viewers/cases";
import {
  findMissingCases,
  findProblems,
  inViewerTest,
  runCases,
  type CheckedStep,
  type Reads,
} from "@/tests/utils/viewers/check-viewers";
import { READ_EXCEPTIONS } from "../../../../../packages/hooks/src/reads/exceptions";
import { buildReadMap, type ClientFunctionScan } from "../../../../../scripts/read-map.mts";

const RUN = requireSuiteEnv("SUPABASE_INTEGRATION");

const readsOf = (scan: ClientFunctionScan) => buildReadMap(scan, READ_EXCEPTIONS).reads;

const rewrite = (functionName: string, from: string, to: string) =>
  `select probe.rewrite('${functionName}', $from$${from}$from$, $to$${to}$to$)`;

const MISTAKES: {
  mistake: string;
  plant: string;
  during: string;
  stopAfter?: number;
  objection: string;
}[] = [
  {
    mistake: "the Audit Log has no trigger, while a function that also writes profiles runs",
    plant: "drop trigger announce_insert on public.audit_logs",
    during: "an App Admin deactivates and reactivates a Member",
    stopAfter: 1,
    objection: "admin did not hear about INSERT on audit_logs, which feeds get_admin_audit_logs",
  },
  {
    mistake: "colleagues are looked up in one Organization of the person",
    plant: rewrite(
      "who_hears_about_profiles",
      "mine.user_id = changed.id AND",
      `mine.id = (SELECT id FROM public.organization_members
         WHERE user_id = changed.id AND organization_id = probe.id('south')) AND`,
    ),
    during: "a person in two Organizations changes their name",
    objection:
      "get_organization_members changed for owner, who heard nothing about UPDATE on profiles",
  },
  {
    mistake: "every invited person hears about the invitation of another",
    plant: rewrite(
      "who_hears_about_organization_invitations",
      "invited.email = changed.email",
      `invited.email IN (SELECT email FROM public.organization_invitations i
         WHERE i.organization_id = changed.organization_id)`,
    ),
    during: "an invitation is revoked",
    objection: "otherInvited heard about UPDATE on organization_invitations and must not",
  },
  {
    mistake: "an ordinary Member hears about invitations",
    plant: rewrite(
      "who_hears_about_organization_invitations",
      "public.org_roles_managed_by(m.org_role) <> '{}'",
      "true",
    ),
    during: "a person is invited",
    objection: "southMember heard about INSERT on organization_invitations and must not",
  },
  {
    mistake: "a person hears about an invitation to the app of another address",
    plant: rewrite("who_hears_about_app_invitations", "invited.email = changed.email", "true"),
    during: "a person without an account is invited to the app",
    objection: "outsider heard about INSERT on app_invitations and must not",
  },
  {
    mistake: "the invited person does not hear that their inviter lost the App Role",
    plant: rewrite(
      "who_hears_about_profiles",
      "public.app_invitations i ON i.invited_by",
      "public.app_invitations i ON i.id",
    ),
    during: "who invited to the app is demoted, restored, deactivated and reactivated",
    stopAfter: 1,
    objection: "get_my_invitation changed for outsider, who heard nothing about UPDATE on profiles",
  },
  {
    mistake: "an invited person hears about a Member who is neither an Owner nor their inviter",
    plant: rewrite(
      "who_hears_about_organization_members",
      "(changed.org_role = 'owner' OR i.invited_by = changed.user_id)",
      "true",
    ),
    during: "the Owner changes the Org Role of a Member",
    objection: "invited heard about UPDATE on organization_members and must not",
  },
  {
    mistake: "only the rows after the change count, so whoever lost access hears nothing",
    plant: rewrite(
      "announce_change",
      "SELECT * FROM before_change UNION ALL SELECT * FROM after_change",
      "SELECT * FROM after_change",
    ),
    during: "the Owner removes a Member, who then misses a change, and comes back",
    stopAfter: 1,
    objection:
      "get_my_organizations changed for southMember, who heard nothing about UPDATE on organization_members",
  },
  {
    mistake: "unpublishing is not announced to visitors",
    plant: rewrite(
      "announce_change",
      "SELECT * FROM before_change UNION ALL SELECT * FROM after_change",
      "SELECT * FROM after_change",
    ),
    during: "a private setting is saved, published, saved again and unpublished",
    objection: "public did not hear about UPDATE on app_settings",
  },
  {
    mistake: "visitors hear about a draft",
    plant: rewrite("who_hears_about_legal_pages", "changed.is_published", "true"),
    during: "a legal page is saved, published and unpublished",
    stopAfter: 1,
    objection: "public heard about UPDATE on legal_pages and must not",
  },
  {
    mistake: "a former Member still hears",
    plant: rewrite("who_hears_about_organizations", "AND m.deleted_at IS NULL", ""),
    during: "the Owner renames the Organization",
    objection: "former heard about UPDATE on organizations and must not",
  },
  {
    mistake: "a Deactivated User still hears about their Organization",
    plant: rewrite("who_hears_about_organizations", "AND person.is_active", ""),
    during: "the Owner renames the Organization",
    objection: "deactivated heard about UPDATE on organizations and must not",
  },
  {
    mistake: "a former App Admin and an outsider hear about the Audit Log",
    plant: rewrite("active_admin_ids", "app_role = 'admin' AND", ""),
    during: "the Audit Log only grows",
    stopAfter: 1,
    objection: "formerAdmin heard about INSERT on audit_logs and must not",
  },
  {
    mistake: "a hard delete announces only the parent",
    plant: "drop trigger announce_delete on public.organization_members",
    during: "an Organization with Members and open invitations is deleted for good",
    objection:
      "get_organization_members changed for member, who heard nothing about DELETE on organizations and DELETE on organization_members",
  },
  {
    mistake: "a statement that changes no row still announces",
    plant: rewrite("announce_change", "changed.list IS NOT NULL AND", ""),
    during: "a save that finds no Profile",
    objection: "changed profiles, and the case does not say who hears about it",
  },
  {
    mistake: "a person hears twice about one statement",
    plant: `create trigger announce_again after insert on public.audit_logs
      referencing new table as after_change for each statement execute function public.announce_change()`,
    during: "the Audit Log only grows",
    stopAfter: 1,
    objection: "admin heard 2 times about INSERT on audit_logs",
  },
  {
    mistake: "people cannot join their own topic",
    plant: 'drop policy "Profile topic owner only" on realtime.messages',
    during: "a person outside every Organization changes their name",
    objection: "get_my_profile changed for outsider, who could not join their topic",
  },
];

const caseNamed = (name: string) => {
  const found = VIEWER_CASES.find((one) => one.name === name);
  if (!found) throw new Error(`no case is named ${name}`);
  return found;
};

describe.skipIf(!RUN)("who hears about each change (integration)", () => {
  let reads: Reads;
  let steps: CheckedStep[];

  beforeAll(() => {
    reads = readsOf(scanClientFunctions());
    steps = runCases(VIEWER_CASES, reads);
  });

  it("tells everyone a screen shows the row to, and nobody else", () => {
    expect(findProblems(steps, reads)).toEqual([]);
  });

  it("has a case for every table of every read, and for every operation", () => {
    expect(findMissingCases(steps, reads)).toEqual([]);
  });

  it("asks for the missing case of a new read, a new table and a table nobody deletes from", () => {
    const planted = readsOf(
      scanClientFunctions(`
        create table public.orders (id int);
        create table public.unread_drafts (id int);
        create function public.get_orders() returns bigint language sql stable security definer
          set search_path = '' as 'select count(*) from public.orders';
        grant execute on function public.get_orders() to authenticated`),
    );
    const withoutPageDeletes = steps.filter(
      ({ label }) => !label.startsWith("legal pages are deleted and added"),
    );
    expect(findMissingCases(withoutPageDeletes, planted)).toEqual([
      "get_orders: READ_CALLS does not say how to call it",
      "get_orders: no case changes its result through orders alone",
      "legal_pages: no case covers INSERT",
      "legal_pages: no case covers DELETE",
      "orders: no case covers INSERT",
      "orders: no case covers UPDATE",
      "orders: no case covers DELETE",
    ]);
  });

  it("objects to each mistake, and names the read, the table, the person and the operation", () => {
    const planted = MISTAKES.map(({ mistake: name, plant, during, stopAfter }) => ({
      name,
      plant,
      steps: caseNamed(during).steps.slice(0, stopAfter),
    }));
    const namedReads = Object.keys(reads).filter((read) =>
      MISTAKES.some(({ objection }) => objection.includes(read)),
    );
    const problems = findProblems(runCases(planted, reads, namedReads), reads);
    const silent = MISTAKES.filter(
      ({ mistake, objection }) =>
        !problems.some((problem) => problem.startsWith(mistake) && problem.includes(objection)),
    );
    expect(silent.map(({ mistake }) => mistake)).toEqual([]);
  });

  it("has a person for every App Role and Org Role of the database", () => {
    const missing = inViewerTest(
      `select probe.roles_without_person();
       select probe.rewrite('app_roles', 'ARRAY[''admin'',', 'ARRAY[''auditor'', ''admin'',');
       select probe.roles_without_person();
       select probe.rewrite('org_roles_managed_by', 'ARRAY[''owner'',', 'ARRAY[''billing'', ''owner'',');
       select probe.roles_without_person()`,
      reads,
    );
    expect(missing.split("\n")).toEqual(["{}", "", "{auditor}", "", "{auditor,billing}"]);
  });
});
