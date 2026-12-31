import { EMAIL_CATALOG } from "../../../../supabase/functions/_shared/emails/catalog";
import { withoutLinks } from "../../../../supabase/functions/_shared/without-links";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  click,
  clickButton,
  close,
  evalJs,
  fill,
  open,
  setCookie,
  setViewport,
  waitForSelector,
  waitForText,
  waitForUrlContains,
} from "./auth/helpers/agent-browser";
import { brand } from "@/lib/brand";
import { extractLink, waitForEmailTo } from "./auth/helpers/mailpit";
import { provisionOAuthFixture, type FixtureHandle } from "./auth/fixtures/oauth-session";
import { deleteTestUser } from "@/tests/utils/delete-test-user";
import { requireSuiteEnv } from "@/tests/utils/require-suite-env";
import { suiteAddress } from "../utils/suite-address";
import { serviceClient } from "@/tests/utils/suite-clients";

const RUN = requireSuiteEnv("E2E");
const APP_URL = suiteAddress("APP_URL");
const TIMEOUT_MS = 120_000;
const RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const SUBJECT = '[aria-label="Subject"]';
const TEXT = '[aria-label="Text of the email"]';
const PREVIEW = 'iframe[title="Preview of the email"]';
const ORIGINAL_ROW = '[aria-label="Versions"] > button:last-of-type';
const SENT_SENTENCE = `Our new sentence for ${withoutLinks(brand.appName)} ${RUN_ID}.`;
const EDITOR_PATH = "/admin/emails/reset_password";
const NEW_SUBJECT = `Reset with new words ${RUN_ID}`;
const LONG_TEXT = Array.from({ length: 40 }, (_, line) => `<p>Line ${line}</p>`).join("");
const LAST_LINE_OF_THE_VERSION = `(() => {
  const region = document.querySelector('[aria-label="Preview of the version"]');
  const frame = region?.querySelector('iframe[title="Preview of this version"]');
  const body = frame?.contentDocument?.body;
  if (!body?.textContent.includes("Line 39")) return "not loaded";
  region.scrollTo(0, region.scrollHeight);
  const lines = [...body.querySelectorAll("*")].filter(
    (element) => element.childElementCount === 0 && element.textContent.trim() !== "",
  );
  const sheet = frame.getBoundingClientRect();
  const scale = sheet.width / frame.clientWidth;
  const end = sheet.top + lines.at(-1).getBoundingClientRect().bottom * scale;
  const visibleEnd = Math.min(sheet.bottom, region.getBoundingClientRect().bottom);
  return frame.clientWidth + (end <= visibleEnd + 1 ? " reached" : " cut");
})()`;
const DROP_THE_BUTTON_AT_THE_BOTTOM = `(() => {
  const text = document.querySelector('[aria-label="Text of the email"]');
  const handle = text.querySelector("[data-drag-handle]");
  handle.scrollIntoView({ block: "center" });
  const { left, bottom } = text.closest("[data-slot=rich-text-editor]").getBoundingClientRect();
  const dataTransfer = new DataTransfer();
  const event = { bubbles: true, cancelable: true, dataTransfer };
  const below = { ...event, clientX: left + 40, clientY: bottom - 12 };
  const emptySpace = document.elementFromPoint(below.clientX, below.clientY);
  handle.dispatchEvent(new MouseEvent("mousedown", event));
  handle.closest("[draggable=true]").dispatchEvent(new DragEvent("dragstart", event));
  emptySpace.dispatchEvent(new DragEvent("dragover", below));
  emptySpace.dispatchEvent(new DragEvent("drop", below));
  handle.dispatchEvent(new DragEvent("dragend", event));
})()`;
const BUTTON_IS_LAST = `document.querySelector('[aria-label="Text of the email"] > :last-child [data-drag-handle]') !== null`;
const SAVE_IS_ABOVE_THE_TOAST = `(() => {
  const save = [...document.querySelectorAll("button")].find((b) => b.textContent === "Save");
  const toast = document.querySelector("[data-sonner-toast]");
  return save.getBoundingClientRect().bottom < toast.offsetParent.getBoundingClientRect().top;
})()`;
const NEW_SENTENCE = `Our new sentence for {{app_name}} ${RUN_ID}.`;

describe.skipIf(!RUN)("An App Admin edits the reset email (E2E)", () => {
  const service = serviceClient();
  let editor: FixtureHandle;
  const personEmail = `edited-reset-${RUN_ID}@example.test`;

  async function versionInUse() {
    const { data, error } = await service
      .from("email_template_versions")
      .select("version, subject")
      .eq("template_key", "reset_password")
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw new Error(`version lookup failed: ${error.message}`);
    return data;
  }

  async function restoreOriginal() {
    const inUse = await versionInUse();
    if (!inUse?.subject) return;
    const { error } = await service.rpc("save_email_template_version", {
      p_template_key: "reset_password",
      p_expected_version: inUse.version,
      p_name: "Reset password",
      p_content: null,
      p_actor_id: editor.userId,
    });
    if (error) throw new Error(`restore failed: ${error.message}`);
  }

  async function signInAsTheAdmin() {
    await open(`${APP_URL}/`);
    await evalJs('localStorage.setItem("cookie-consent", "denied")');
    for (const cookie of editor.cookies) {
      await setCookie({ ...cookie, path: "/", sameSite: "Lax" });
    }
  }

  async function openTheResetEmail() {
    await signInAsTheAdmin();
    await open(`${APP_URL}${EDITOR_PATH}`);
    await waitForSelector(TEXT);
    await waitForSelector(SUBJECT);
  }

  const command = (selector: string, call: string) =>
    evalJs(`document.querySelector(${JSON.stringify(selector)}).editor.commands.${call}`);

  const writeSubject = (subject: string) =>
    command(SUBJECT, `setContent(${JSON.stringify(subject)}, { emitUpdate: true })`);

  const inPreview = (path: string) => evalJs(`document.querySelector('${PREVIEW}')?.${path} ?? ""`);
  const previewedHtml = () => inPreview("contentDocument.documentElement.outerHTML");

  beforeEach(async () => {
    editor = await provisionOAuthFixture({ appRole: "admin" });
    await restoreOriginal();
  });

  afterEach(async () => {
    await close();
    await restoreOriginal();
    await editor.cleanup();
  });

  it(
    "sends the new text, in both parts, with a link that works",
    async ({ onTestFinished }) => {
      const { data, error } = await service.auth.admin.createUser({
        email: personEmail,
        password: "Password123!",
        email_confirm: true,
      });
      if (error) throw new Error(`createUser failed: ${error.message}`);
      onTestFinished(() => deleteTestUser(service, data.user.id));
      await openTheResetEmail();
      await writeSubject(NEW_SUBJECT);
      await command(TEXT, `insertContentAt(0, ${JSON.stringify(LONG_TEXT)})`);
      await command(TEXT, `insertContentAt(0, ${JSON.stringify(NEW_SENTENCE)})`);
      await expect.poll(previewedHtml, { timeout: 20_000 }).toContain(SENT_SENTENCE);
      await clickButton("Save");
      await waitForText("Email saved.");
      expect(await evalJs(SAVE_IS_ABOVE_THE_TOAST)).toBe("true");

      await close();
      const startedAt = new Date();
      await open(`${APP_URL}/forgot-password`);
      await waitForSelector("input[name=email]");
      await fill("input[name=email]", personEmail);
      await click("button[type=submit]");
      await waitForText("Check your email");

      const email = await waitForEmailTo(personEmail, { since: startedAt, timeoutMs: 20_000 });
      expect(email.Subject).toBe(NEW_SUBJECT);
      expect(email.HTML).toContain(SENT_SENTENCE);
      expect(email.Text?.replace(/\s+/g, " ")).toContain(SENT_SENTENCE);

      await open(extractLink(email));
      await waitForSelector("button[type=submit]");
      await click("button[type=submit]");
      await waitForUrlContains("/update-password");

      await close();
      await openTheResetEmail();
      await clickButton("History");
      await waitForText("Always today's text in code");
      const lastLine = () => evalJs(LAST_LINE_OF_THE_VERSION);
      await expect.poll(lastLine, { timeout: 15_000 }).toBe("600 reached");
      await click('[role="dialog"] [aria-label="Preview size"] button:last-of-type');
      await expect.poll(lastLine, { timeout: 15_000 }).toBe("375 reached");
      await evalJs(`document.querySelector('${ORIGINAL_ROW}').scrollIntoView()`);
      await click(ORIGINAL_ROW);
      await waitForSelector('iframe[title="Preview of this version"]');
      await clickButton("Restore this version");
      await expect
        .poll(() => evalJs('document.querySelector("[role=dialog]") === null'))
        .toBe("true");
      await waitForText("Not saved yet");
      await expect
        .poll(() => evalJs(`document.querySelector('${SUBJECT}').textContent`))
        .toContain(EMAIL_CATALOG.reset_password.original.subject);
      expect((await versionInUse())?.subject).toBe(NEW_SUBJECT);
      await clickButton("Save");
      await waitForText("Email saved.");
      expect(await versionInUse()).toEqual({ version: expect.any(Number), subject: null });
    },
    TIMEOUT_MS,
  );

  it(
    "keeps the place of the reader when the preview is refreshed, and starts another email at the top",
    async () => {
      const region = `document.querySelector('[aria-label="Email"][role="region"]')`;
      const scrolled = () => evalJs(`${region}.scrollTop`).then(Number);
      await openTheResetEmail();
      expect(await evalJs(BUTTON_IS_LAST)).toBe("false");
      await evalJs(DROP_THE_BUTTON_AT_THE_BOTTOM);
      await expect.poll(() => evalJs(BUTTON_IS_LAST)).toBe("true");
      await waitForSelector(PREVIEW);
      await command(TEXT, `insertContentAt(0, ${JSON.stringify(LONG_TEXT)})`);
      await expect.poll(previewedHtml, { timeout: 15_000 }).toContain("Line 39");
      await expect
        .poll(() => evalJs(`${region}.scrollTo(0, 600), ${region}.scrollTop`).then(Number))
        .toBe(600);

      await writeSubject(NEW_SUBJECT);
      await expect.poll(previewedHtml, { timeout: 15_000 }).toContain(NEW_SUBJECT);
      expect(await scrolled()).toBe(600);

      const welcome = 'nav[aria-label="Emails"] a[href="/admin/emails/welcome"]';
      await evalJs(`document.querySelector('${welcome}').scrollIntoView()`);
      await click(welcome);
      await waitForText("Leave without saving?");
      await clickButton("Leave");
      await waitForUrlContains("/admin/emails/welcome");
      await expect
        .poll(previewedHtml, { timeout: 15_000 })
        .toContain("Open your dashboard to get started");
      expect(await scrolled()).toBe(0);
    },
    TIMEOUT_MS,
  );

  it(
    "changes of email from the sheet of a phone, and asks first over unsaved changes",
    async () => {
      const welcome = '[role="dialog"] a[href="/admin/emails/welcome"]';
      const isGone = (role: string) => evalJs(`document.querySelector("[role=${role}]") === null`);
      const isUncovered = (link: string) =>
        evalJs(`(() => {
          const target = document.querySelector(${JSON.stringify(link)});
          const { x, y, width, height } = target.getBoundingClientRect();
          return target.contains(document.elementFromPoint(x + width / 2, y + height / 2));
        })()`);
      const clickInTheSheet = async (link: string) => {
        await waitForSelector(link);
        await expect.poll(() => isUncovered(link)).toBe("true");
        await click(link);
      };
      await openTheResetEmail();
      await setViewport(390, 844);
      await clickButton("Emails");
      await clickInTheSheet('[role="dialog"] a[aria-current="page"]');
      await expect.poll(() => isGone("dialog")).toBe("true");

      await writeSubject(NEW_SUBJECT);
      await waitForText("Not saved yet");
      await clickButton("Emails");
      await clickInTheSheet(welcome);
      await waitForText("Leave without saving?");
      await clickButton("Cancel");
      await expect.poll(() => isGone("alertdialog")).toBe("true");
      expect(await evalJs("location.pathname")).toBe(EDITOR_PATH);
      expect(await evalJs('document.activeElement.getAttribute("href")')).toBe(
        "/admin/emails/welcome",
      );

      await clickInTheSheet(welcome);
      await waitForText("Leave without saving?");
      await expect.poll(() => isGone("dialog")).toBe("true");
      await clickButton("Leave");
      await waitForUrlContains("/admin/emails/welcome");
      await expect.poll(() => isGone("dialog")).toBe("true");

      await click("[role=tab][id$=preview]");
      const heightOnScreen = () => inPreview("getBoundingClientRect().height").then(Number);
      await expect.poll(heightOnScreen, { timeout: 15_000 }).toBeGreaterThan(300);

      const isWholeOnScreen = (what: string) => () =>
        evalJs(`(() => {
          const target = ${what};
          const { x, y, height, right, bottom } = target.getBoundingClientRect();
          return height > 0 && x >= 0 && y >= 0 && right <= innerWidth && bottom <= innerHeight;
        })()`);
      await clickButton("History");
      await waitForSelector(ORIGINAL_ROW);
      const firstRow = `document.querySelector('[aria-label="Versions"] > button')`;
      await expect.poll(isWholeOnScreen(firstRow)).toBe("true");
      await evalJs(`document.querySelector('${ORIGINAL_ROW}').scrollIntoView()`);
      await click(ORIGINAL_ROW);
      const restore = `[...document.querySelectorAll("[role=dialog] button")].find((b) => b.textContent === "Restore this version")`;
      const version = `document.querySelector('[aria-label="Preview of the version"]')`;
      await expect.poll(isWholeOnScreen(restore)).toBe("true");
      await expect.poll(isWholeOnScreen(version)).toBe("true");
      await click('[aria-label="Back to the versions"]');
      await expect.poll(isWholeOnScreen(`document.querySelector('${ORIGINAL_ROW}')`)).toBe("true");
    },
    TIMEOUT_MS,
  );

  it(
    "asks at the first step back over the changes after a refreshed preview",
    async () => {
      const path = () => evalJs("location.pathname");
      await signInAsTheAdmin();
      await open(`${APP_URL}/admin/emails`);
      await waitForSelector(`a[href="${EDITOR_PATH}"]`);
      await click(`a[href="${EDITOR_PATH}"]`);
      await waitForSelector(SUBJECT);
      await waitForSelector(PREVIEW);
      await writeSubject(NEW_SUBJECT);
      await waitForText("Not saved yet");
      await expect.poll(previewedHtml, { timeout: 15_000 }).toContain(NEW_SUBJECT);

      await evalJs("history.back()");
      await waitForText("Leave without saving?");
      await clickButton("Cancel");
      await expect
        .poll(() => evalJs('document.querySelector("[role=alertdialog]") === null'))
        .toBe("true");
      expect(await path()).toBe(EDITOR_PATH);
      expect(await evalJs(`document.querySelector('${SUBJECT}').textContent`)).toBe(NEW_SUBJECT);

      await evalJs("history.back()");
      await waitForText("Leave without saving?");
      await clickButton("Leave");
      await expect.poll(path, { timeout: 15_000 }).toBe("/admin/emails");
      expect((await versionInUse())?.subject ?? null).toBeNull();
    },
    TIMEOUT_MS,
  );
});
