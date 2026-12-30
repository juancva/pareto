"use client";

import { createContext, useContext, useState, type Dispatch, type SetStateAction } from "react";
import { UnsavedChangesGuard } from "@/components/unsaved-changes-guard";
import type { LegalSlug } from "@/lib/legal/legal-pages";
import { ADMIN_ROUTES } from "@/lib/routes";

interface LegalDraft {
  content: string;
  savedContent: string;
  expectedUpdatedAt: string | null;
  isSaving: boolean;
}

const ifOutstanding = (draft: LegalDraft | undefined) =>
  draft && (draft.isSaving || draft.content !== draft.savedContent) ? draft : undefined;

type LegalDrafts = Partial<Record<LegalSlug, LegalDraft>>;

const LegalDraftsContext = createContext<
  [LegalDrafts, Dispatch<SetStateAction<LegalDrafts>>] | null
>(null);

const isInSettings = (pathname: string) =>
  pathname === ADMIN_ROUTES.settings || pathname.startsWith(`${ADMIN_ROUTES.settings}/`);

export function LegalDraftsProvider({ children }: { children: React.ReactNode }) {
  const [drafts, setDrafts] = useState<LegalDrafts>({});
  const isDirty = Object.values(drafts).some((draft) => draft !== undefined);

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

  const updateDraft = (next: (current: LegalDraft | undefined) => LegalDraft | undefined) =>
    setDrafts((current) => ({ ...current, [slug]: ifOutstanding(next(current[slug])) }));

  return { draft: drafts[slug], updateDraft };
}
