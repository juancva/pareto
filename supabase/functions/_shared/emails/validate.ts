import {
  EMAIL_CATALOG,
  type EmailAction,
  type EmailContent,
  type EmailKey,
  type EmailTemplate,
  isWrittenByPeople,
} from "./catalog.ts";
import { isRecord } from "../is-record.ts";
import { everyNode, normalizeDocument } from "./internal/document.ts";
import { isAllowedLink, linkAsSaved, linkAsWritten, SUPPORT_LINK } from "./internal/links.ts";
import { valuesOfSubject } from "./internal/values.ts";
import { fillVariables, unknownVariables } from "./internal/variables.ts";

export { linkAsSaved, linkAsWritten, SUPPORT_LINK };

export interface EmailProblem {
  field: keyof EmailContent;
  message: string;
}

export type EmailCheck<T = EmailContent> =
  { ok: true; content: T } | { ok: false; problems: EmailProblem[] };

const MAX_NAME_LENGTH = 80;
const MAX_SUBJECT_LENGTH = 60;
const MAX_LABEL_LENGTH = 40;
const MAX_BODY_BYTES = 24_000;

type Refuse = (field: EmailProblem["field"], message: string) => void;

const textOrEmpty = (value: unknown) => (typeof value === "string" ? value.trim() : "");

export function nameProblem(name: string): string | null {
  const { length } = name.trim();
  if (length === 0) return "Write a name.";
  return length > MAX_NAME_LENGTH ? `Use ${MAX_NAME_LENGTH} characters or fewer.` : null;
}

const PLACE_NAMES = {
  subject: "the subject",
  button_label: "the button",
  link: "a link",
} as const;

export type EmailTextField = Exclude<EmailPlace, "link">;

type EmailPlace = "body" | keyof typeof PLACE_NAMES;

export const variablesOfField = ({ variables }: EmailTemplate, place: EmailPlace) =>
  place === "body" ? variables : variables.filter((name) => !isWrittenByPeople(name));

function checkText(place: EmailPlace, text: string, template: EmailTemplate, refuse: Refuse): void {
  const field = place === "link" ? "body" : place;
  for (const written of unknownVariables(text, template.variables)) {
    refuse(field, `${written} is not a variable of this email.`);
  }
  if (place === "body") return;
  const allowed = variablesOfField(template, place);
  for (const name of template.variables) {
    if (allowed.includes(name) || !text.includes(`{{${name}}}`)) continue;
    refuse(
      field,
      `{{${name}}} is written by people. Use it in the text, not in ${PLACE_NAMES[place]}.`,
    );
  }
}

export const BLOCKS_OF_ACTION = {
  link: { emailButton: "one", emailCode: "none" },
  code: { emailButton: "none", emailCode: "one" },
  own: { emailButton: "optional", emailCode: "none" },
  none: { emailButton: "none", emailCode: "none" },
} as const satisfies Record<EmailAction, Record<string, "one" | "optional" | "none">>;

const hasButton = ({ content }: EmailContent["body"]) =>
  everyNode(content).some(({ type }) => type === "emailButton");

const BLOCK_NAMES = { emailButton: "button", emailCode: "code" } as const;

function checkBlocks({ action }: EmailTemplate, { body }: EmailContent, refuse: Refuse): void {
  const nodes = everyNode(body.content);
  for (const type of ["emailButton", "emailCode"] as const) {
    const count = nodes.filter((node) => node.type === type).length;
    const allowed = BLOCKS_OF_ACTION[action][type];
    if (allowed === "one" && count === 0) {
      refuse("body", `This email needs its ${BLOCK_NAMES[type]}.`);
    } else if (allowed === "none" ? count > 0 : count > 1) {
      refuse(
        "body",
        `This email has ${allowed === "none" ? "no" : "only one"} ${BLOCK_NAMES[type]}.`,
      );
    }
  }
}

const LINK_RULE = `Use an address that starts with https://, a page of the app that starts with /, or ${SUPPORT_LINK}. An address has no user name, spaces, other braces or backslashes.`;

export function linkProblem(href: string): string | null {
  return isAllowedLink(linkAsSaved(href)) ? null : LINK_RULE;
}

function checkBody(template: EmailTemplate, content: EmailContent, refuse: Refuse): void {
  if (new TextEncoder().encode(JSON.stringify(content.body)).length > MAX_BODY_BYTES) {
    refuse("body", "The text is too long.");
  }
  for (const node of everyNode(content.body.content)) {
    if (node.type !== "text") continue;
    const isLinked = node.marks?.some(({ type }) => type === "link");
    checkText(isLinked ? "link" : "body", node.text, template, refuse);
    for (const mark of node.marks ?? []) {
      const problem = mark.type === "link" && linkProblem(mark.attrs.href);
      if (problem) refuse("body", `Change the link of “${node.text.slice(0, 40)}”. ${problem}`);
    }
  }
  checkBlocks(template, content, refuse);
}

function checkSubject(template: EmailTemplate, { subject }: EmailContent, refuse: Refuse): void {
  if (!subject) refuse("subject", "Write a subject.");
  checkText("subject", subject, template, refuse);
}

function checkButton(template: EmailTemplate, content: EmailContent, refuse: Refuse): void {
  if (!hasButton(content.body)) return;
  const label = content.button_label ?? "";
  if (!label) refuse("button_label", "Write the text of the button.");
  if (label.length > MAX_LABEL_LENGTH) {
    refuse("button_label", `Use ${MAX_LABEL_LENGTH} characters or fewer.`);
  }
  checkText("button_label", label, template, refuse);
  const address = content.button_url ?? "";
  if (template.action !== "own") {
    if (address) refuse("button_url", "The app writes the address of this button.");
    return;
  }
  const problem = linkProblem(address);
  if (problem) refuse("button_url", problem);
}

function normalizeEmail(written: unknown, refuse: Refuse): EmailContent {
  const fields = isRecord(written) ? written : {};
  const body = normalizeDocument(fields.body, (message) => refuse("body", message));
  const button = hasButton(body) ? fields : {};
  return {
    subject: textOrEmpty(fields.subject),
    body,
    button_label: textOrEmpty(button.button_label) || null,
    button_url: linkAsSaved(textOrEmpty(button.button_url)) || null,
  };
}

export function isSameEmail(one: unknown, other: unknown): boolean {
  const [first, second] = [one, other].map((written) =>
    JSON.stringify(normalizeEmail(written, () => {})),
  );
  return first === second;
}

export function validateEmail(key: EmailKey, written: unknown): EmailCheck {
  const template: EmailTemplate = EMAIL_CATALOG[key];
  const problems: EmailProblem[] = [];
  const refuse: Refuse = (field, message) => void problems.push({ field, message });
  const content = normalizeEmail(written, refuse);

  checkSubject(template, content, refuse);
  checkBody(template, content, refuse);
  checkButton(template, content, refuse);
  return problems.length > 0 ? { ok: false, problems } : { ok: true, content };
}

export const subjectAsSent = (key: EmailKey, subject: string, siteUrl: string) =>
  fillVariables(subject, valuesOfSubject(EMAIL_CATALOG[key], siteUrl));

export function validateEmailToSave(key: EmailKey, written: unknown, siteUrl: string): EmailCheck {
  const check = validateEmail(key, written);
  const template: EmailTemplate = EMAIL_CATALOG[key];
  if (!check.ok || isSameEmail(check.content, template.original)) return check;
  const subject = subjectAsSent(key, check.content.subject, siteUrl);
  if (subject.length > MAX_SUBJECT_LENGTH) {
    const message = `Use ${MAX_SUBJECT_LENGTH} characters or fewer. It has ${subject.length} once its variables are filled.`;
    return { ok: false, problems: [{ field: "subject", message }] };
  }
  return check;
}
