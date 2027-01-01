"use client";

import { createContext, useContext, useState, type Dispatch, type SetStateAction } from "react";
import { UnsavedChangesGuard } from "@/components/unsaved-changes-guard";
import type { LegalSlug } from "@/lib/legal/legal-pages";
import { ADMIN_ROUTES } from "@/lib/routes";

export interface LegalDraft {
  content: string;
  savedContent: string;
  updatedAt: string | null;
  openedAt: string | null;
  isSaving: boolean;
  error: Error | null;
}

export const isOutstanding = ({ isSaving, content, savedContent }: LegalDraft) =>
  isSaving || content !== savedContent;

type LegalDrafts = Partial<Record<LegalSlug, LegalDraft>>;

const LegalDraftsContext = createContext<
  [LegalDrafts, Dispatch<SetStateAction<LegalDrafts>>] | null
>(null);

const isInSettings = (pathname: string) =>
  pathname === ADMIN_ROUTES.settings || pathname.startsWith(`${ADMIN_ROUTES.settings}/`);

export function LegalDraftsProvider({ children }: { children: React.ReactNode }) {
  const [drafts, setDrafts] = useState<LegalDrafts>({});
  const isDirty = Object.values(drafts).some(isOutstanding);

  return (
    <LegalDraftsContext value={[drafts, setDrafts]}>
      {children}
      <UnsavedChangesGuard isDirty={isDirty} keepsChangesAt={isInSettings} />
    </LegalDraftsContext>
  );
}

export function useLegalDraft(slug: LegalSlug) {
  const context = useContext(LegalDraftsContext);
  if (!context) throw new Error("useLegalDraft needs a LegalDraftsProvider");
  const [drafts, setDrafts] = context;

  const setDraft = (next: (current: LegalDraft | undefined) => LegalDraft) =>
    setDrafts((current) => ({ ...current, [slug]: next(current[slug]) }));

  return [drafts[slug], setDraft] as const;
}
