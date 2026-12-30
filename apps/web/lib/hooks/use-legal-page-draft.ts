"use client";

import {
  isOutstanding,
  useLegalDraft,
  type LegalDraft,
} from "@/components/admin/legal-drafts-provider";
import { useSaveLegalPage } from "@/lib/hooks/use-save-legal-page";
import type { LegalSlug } from "@/lib/legal/legal-pages";

const timeOf = (updatedAt: string | null) => (updatedAt ? Date.parse(updatedAt) : 0);

export function useLegalPageDraft(
  slug: LegalSlug,
  { content, updatedAt }: { content: string; updatedAt: string | null },
) {
  const { mutateAsync, error } = useSaveLegalPage();
  const [kept, setKept] = useLegalDraft(slug);

  const published: LegalDraft = {
    content,
    savedContent: content,
    updatedAt,
    openedAt: updatedAt,
    isSaving: false,
  };

  const draftFrom = (current: LegalDraft | undefined): LegalDraft =>
    current && (isOutstanding(current) || timeOf(current.updatedAt) >= timeOf(updatedAt))
      ? current
      : published;

  const draft = draftFrom(kept);

  const updateDraft = (change: (current: LegalDraft) => Partial<LegalDraft>) =>
    setKept((current) => {
      const latest = draftFrom(current);
      return { ...latest, ...change(latest) };
    });

  const setContent = (next: string, before: string) =>
    updateDraft((current) => ({
      content: next,
      savedContent: current.content === current.savedContent ? before : current.savedContent,
    }));

  async function save(): Promise<boolean> {
    if (draft.isSaving) return false;
    const isEdited = draft.content !== draft.savedContent;
    updateDraft(() => ({ isSaving: true }));
    const saved = await mutateAsync({
      slug,
      contentHtml: draft.content,
      expectedUpdatedAt: draft.updatedAt,
    }).catch(() => null);
    if (!saved) {
      updateDraft(() => ({ isSaving: false }));
      return false;
    }
    updateDraft((current) => {
      const savedContent = isEdited ? draft.content : current.savedContent;
      const isUntouched = current.content === savedContent;
      return {
        content: isUntouched ? saved.contentHtml : current.content,
        savedContent: isUntouched ? saved.contentHtml : savedContent,
        updatedAt: saved.updatedAt,
        isSaving: false,
      };
    });
    return true;
  }

  return {
    content: draft.content,
    openedAt: draft.openedAt,
    isSaving: draft.isSaving,
    setContent,
    loadLatest: () => setKept(() => published),
    save,
    error,
  };
}
