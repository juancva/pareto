import {
  type EmailTemplate,
  type EmailVariable,
  isWrittenByPeople,
  type WrittenByPeople,
} from "../catalog.ts";
import { brand } from "../../brand.ts";
import { withoutLinks } from "../../without-links.ts";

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

export function valuesOfText(
  template: EmailTemplate,
  appUrl: string,
  filling: EmailFilling,
): Record<string, string> {
  const values = valuesOfSubject(template, appUrl);
  const writtenByPeople = Object.entries(filling)
    .filter(([name]) => isWrittenByPeople(name))
    .map(([name, value]) => [name, withoutLinks(value)]);
  return {
    ...values,
    app_name: withoutLinks(values.app_name),
    ...Object.fromEntries(writtenByPeople),
  };
}
