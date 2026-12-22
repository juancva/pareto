"use client";

import { useState } from "react";
import Link from "next/link";
import { Checkbox } from "@/components/ui/checkbox";

interface TermsConsentProps {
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
  return (
    <>
      <LegalLink href="/legal/terms">Terms of service</LegalLink> and{" "}
      <LegalLink href="/legal/privacy">Privacy policy</LegalLink>
    </>
  );
}

export function ContinuingAcceptsTerms({ shownVersions }: { shownVersions: string }) {
  const [firstShownVersions] = useState(shownVersions);

  return (
    <div className="flex flex-col gap-2">
      <p className="text-muted-foreground text-sm">
        By continuing, you accept the <LegalLinks />.
      </p>
      <p role="status" className="text-sm font-medium empty:hidden">
        {shownVersions !== firstShownVersions &&
          "The terms changed while this page was open. Read them before you continue."}
      </p>
    </div>
  );
}

export function TermsConsent({ checked, onCheckedChange, isMissing }: TermsConsentProps) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-start gap-2">
        <Checkbox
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
