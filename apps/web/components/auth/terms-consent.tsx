"use client";

import { Fragment, useState, type Ref } from "react";
import Link from "next/link";
import { ERROR_TEXT } from "@repo/db/errors";
import { Checkbox } from "@/components/ui/checkbox";
import { LEGAL_PAGES, LEGAL_SLUGS, legalPath } from "@/lib/legal/legal-pages";

interface TermsConsentProps {
  checkboxRef: Ref<HTMLButtonElement>;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  isMissing: boolean;
}

function LegalLink({ href, children }: { href: string; children: string }) {
  return (
    <Link
      href={href}
      className="hover:text-foreground underline underline-offset-4"
      target="_blank"
      rel="noopener noreferrer"
    >
      {children}
    </Link>
  );
}

function LegalLinks() {
  return LEGAL_SLUGS.map((slug, index) => (
    <Fragment key={slug}>
      {index > 0 && " and "}
      <LegalLink href={legalPath(slug)}>{LEGAL_PAGES[slug].title}</LegalLink>
    </Fragment>
  ));
}

export function ContinuingAcceptsTerms({ shownVersions }: { shownVersions: string }) {
  const [firstShownVersions] = useState(shownVersions);

  return (
    <div className="flex flex-col gap-2">
      <p className="text-muted-foreground text-sm">
        By continuing, you accept the <LegalLinks />.
      </p>
      <p role="status" className="text-sm font-medium empty:hidden">
        {shownVersions !== firstShownVersions && ERROR_TEXT.terms_changed}
      </p>
    </div>
  );
}

export function TermsConsent({
  checkboxRef,
  checked,
  onCheckedChange,
  isMissing,
}: TermsConsentProps) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-start gap-2">
        <Checkbox
          ref={checkboxRef}
          id="terms"
          checked={checked}
          onCheckedChange={(next) => onCheckedChange(next === true)}
          aria-required="true"
          aria-invalid={isMissing}
          aria-describedby={isMissing ? "terms-error" : undefined}
        />
        <label htmlFor="terms" className="text-muted-foreground text-sm leading-relaxed">
          I agree to the <LegalLinks />
        </label>
      </div>
      {isMissing && (
        <p id="terms-error" role="alert" className="text-destructive text-sm font-medium">
          You must accept the terms of service and privacy policy to continue.
        </p>
      )}
    </div>
  );
}
