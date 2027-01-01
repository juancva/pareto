import {
  type EmailTemplate,
  type EmailVariable,
  isWrittenByPeople,
  type WrittenByPeople,
} from "../catalog.ts";
import { brand } from "../../brand.ts";
import { withoutLinks } from "../../without-links.ts";
import { fillVariables } from "./variables.ts";

export type EmailFilling = Partial<Record<WrittenByPeople | "secret", string>>;

export function valuesOfSubject(
  { expires_in = "" }: EmailTemplate,
  appUrl: string,
): Record<Exclude<EmailVariable, WrittenByPeople>, string> {
  return {
    app_name: brand.appName,
    app_url: appUrl.replace(/\/+$/, ""),
    support_email: brand.supportEmail,
    expires_in,
  };
}

export const fillSubject = (subject: string, template: EmailTemplate, appUrl: string) =>
  fillVariables(subject, valuesOfSubject(template, appUrl)).replace(/\p{Cc}+/gu, " ");

const LINE_BREAKS_AND_CONTROLS = /[\p{Cc}\p{Zl}\p{Zp}]+/gu;
const DIRECTION_MARKS = /\p{Bidi_Control}/gu;

const onOneLineInOrder = (value: string) =>
  value.replace(LINE_BREAKS_AND_CONTROLS, " ").replace(DIRECTION_MARKS, "");

export function valuesOfText(
  template: EmailTemplate,
  appUrl: string,
  filling: EmailFilling,
): Record<string, string> {
  const values = valuesOfSubject(template, appUrl);
  const writtenByPeople = Object.entries(filling)
    .filter(([name]) => isWrittenByPeople(name))
    .map(([name, value]) => [name, withoutLinks(onOneLineInOrder(value))]);
  return {
    ...values,
    app_name: withoutLinks(values.app_name),
    ...Object.fromEntries(writtenByPeople),
  };
}
