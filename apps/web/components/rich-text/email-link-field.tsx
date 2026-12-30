import { useId } from "react";

import {
  type ListedOption,
  matchingOptions,
  OptionList,
  useOptionList,
} from "@/components/option-list";
import type { LinkAddressProps, LinkField } from "@/components/rich-text/link-popover";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  linkAsSaved,
  linkAsWritten,
  linkProblem,
  SUPPORT_LINK,
} from "@/lib/emails/email-templates";
import { LEGAL_PAGES, LEGAL_SLUGS, legalPath } from "@/lib/legal/legal-pages";
import { PORTAL_ROUTES } from "@/lib/routes";

const APP_PAGES: ListedOption[] = [
  { code: "/", label: "Home" },
  { code: "/login", label: "Log in" },
  { code: "/forgot-password", label: "Forgot password" },
  { code: PORTAL_ROUTES.home, label: "Dashboard" },
  { code: PORTAL_ROUTES.account, label: "Account" },
  ...LEGAL_SLUGS.map((slug) => ({ code: legalPath(slug), label: LEGAL_PAGES[slug].title })),
];

export function EmailLinkAddress({
  address,
  problem,
  onChange,
  label = "Link",
}: LinkAddressProps & { label?: string }) {
  const id = useId();
  const written = linkAsWritten(address);
  const isPicked = APP_PAGES.some(({ code }) => code === written);
  const { list, activeId, handleKey, restart } = useOptionList({
    options: isPicked ? [] : matchingOptions(APP_PAGES, written),
    isFirstActive: false,
    onPick: ({ code }) => onChange(linkAsSaved(code)),
  });
  const hasPages = list.options.length > 0;

  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        role="combobox"
        aria-expanded={hasPages}
        aria-controls={list.id}
        aria-activedescendant={activeId}
        aria-autocomplete="list"
        aria-required="true"
        aria-invalid={problem !== null}
        aria-describedby={`${id}-hint ${id}-problem`}
        autoComplete="off"
        value={written}
        onChange={({ target }) => {
          restart();
          onChange(linkAsSaved(target.value));
        }}
        onKeyDown={(event) => {
          if (handleKey(event.key)) event.preventDefault();
        }}
      />
      <p id={`${id}-problem`} aria-live="polite" className="text-destructive empty:hidden">
        {problem}
      </p>
      {problem === null && (
        <p id={`${id}-hint`} className="text-muted-foreground text-xs">
          An address that starts with https://, a page of the app, or {SUPPORT_LINK}.
        </p>
      )}
      {hasPages && (
        <div className="max-h-48 overflow-y-auto rounded-md border">
          <OptionList {...list} label="Pages of the app" />
        </div>
      )}
    </div>
  );
}

export const EMAIL_LINK_FIELD: LinkField = {
  Address: EmailLinkAddress,
  problemOf: linkProblem,
  defaultText: (address) => (address === SUPPORT_LINK ? "Contact support" : address),
};
