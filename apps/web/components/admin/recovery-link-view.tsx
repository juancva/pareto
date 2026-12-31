"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";

import { isSameEmail } from "@repo/validators";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { toast } from "@/components/ui/sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AlertDialogCancel,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type Props = {
  link: string;
  email: string;
  emailAtOpening: string;
};

export function RecoveryLinkView({ link, email, emailAtOpening }: Props) {
  const [copied, setCopied] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const id = requestAnimationFrame(() => closeRef.current?.focus());
    return () => cancelAnimationFrame(id);
  }, []);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy automatically. Select the link manually.");
    }
  };

  return (
    <>
      <span role="status" aria-live="polite" className="sr-only">
        {copied ? "Link copied to clipboard" : ""}
      </span>
      <AlertDialogHeader>
        <AlertDialogTitle>Reset password link</AlertDialogTitle>
        <AlertDialogDescription>
          Copy this link and send it securely to{" "}
          <span className="text-foreground font-medium">{email}</span>. It expires in 60 minutes.
        </AlertDialogDescription>
      </AlertDialogHeader>
      {!isSameEmail(email, emailAtOpening) && (
        <Alert variant="destructive">
          <AlertDescription>
            This user&apos;s email changed from {emailAtOpening} to {email}. Do not send the link to
            the old address.
          </AlertDescription>
        </Alert>
      )}
      <div className="flex items-center gap-2">
        <Input
          readOnly
          value={link}
          onFocus={(e) => e.currentTarget.select()}
          aria-label="Recovery link"
          className="font-mono text-xs"
          autoComplete="off"
          spellCheck={false}
        />
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={handleCopy}
          aria-label={copied ? "Copied" : "Copy link"}
        >
          {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
        </Button>
      </div>
      <AlertDialogFooter>
        <AlertDialogCancel ref={closeRef}>Close</AlertDialogCancel>
      </AlertDialogFooter>
    </>
  );
}
