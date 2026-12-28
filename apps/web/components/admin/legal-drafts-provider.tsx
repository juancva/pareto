"use client";

import { createContext, useContext, useState, type Dispatch, type SetStateAction } from "react";
import type { LegalPageInput } from "@/lib/hooks/use-save-legal-page";

interface LegalDraft {
  content: string;
  expectedUpdatedAt: string | null;
}

type LegalDrafts = Partial<Record<LegalPageInput["slug"], LegalDraft>>;

const LegalDraftsContext = createContext<
  [LegalDrafts, Dispatch<SetStateAction<LegalDrafts>>] | null
>(null);

export function LegalDraftsProvider({ children }: { children: React.ReactNode }) {
  return <LegalDraftsContext value={useState<LegalDrafts>({})}>{children}</LegalDraftsContext>;
}

export function useLegalDraft(slug: LegalPageInput["slug"]) {
  const context = useContext(LegalDraftsContext);
  if (!context) throw new Error("useLegalDraft needs a LegalDraftsProvider");
  const [drafts, setDrafts] = context;

  const updateDraft = (next: (current: LegalDraft | undefined) => LegalDraft | undefined) =>
    setDrafts((current) => ({ ...current, [slug]: next(current[slug]) }));

  return { draft: drafts[slug], updateDraft };
}
