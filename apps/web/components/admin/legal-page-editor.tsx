"use client";

import { useRef, useState } from "react";
import { Eye, History, Loader2 } from "lucide-react";
import { errorText, toAppError } from "@repo/db/errors";
import { ConflictDialog } from "@/components/admin/conflict-dialog";
import { FormAlert } from "@/components/form-alert";
import { RichTextEditor } from "@/components/rich-text-editor";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/components/ui/sonner";
import { LocalDateTime } from "@/components/viewer-time";
import { reportFailure } from "@/lib/errors/report-failure";
import { useLegalPageDraft } from "@/lib/hooks/use-legal-page-draft";
import type { LegalPageInput } from "@/lib/hooks/use-save-legal-page";
import { LEGAL_PAGES, legalPath, type LegalSlug } from "@/lib/legal/legal-pages";

interface LegalPageEditorProps {
  slug: LegalSlug;
  initialContent: string;
  updatedAt: string | null;
  onSave: (data: LegalPageInput) => Promise<{ updatedAt: string }>;
}

function PublishedPageLink({ slug }: { slug: LegalSlug }) {
  return (
    <Button variant="outline" size="sm" asChild>
      <a
        href={legalPath(slug)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`View published page: ${LEGAL_PAGES[slug].title} (opens in new tab)`}
      >
        <Eye className="mr-1.5 size-4" aria-hidden />
        View published page
      </a>
    </Button>
  );
}

function LastSave({ updatedAt }: { updatedAt: string | null }) {
  return (
    <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
      <History className="size-3.5 shrink-0 opacity-80" aria-hidden />
      <span>
        {updatedAt ? (
          <>
            Last updated on <LocalDateTime iso={updatedAt} />
          </>
        ) : (
          "Not yet saved."
        )}
      </span>
    </p>
  );
}

function useLegalPageForm({ slug, initialContent, updatedAt, onSave }: LegalPageEditorProps) {
  const { title } = LEGAL_PAGES[slug];
  const savingRef = useRef(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [conflictOpen, setConflictOpen] = useState(false);
  const draft = useLegalPageDraft(slug, { content: initialContent, updatedAt });

  async function save() {
    if (savingRef.current) return;
    savingRef.current = true;
    setIsSaving(true);
    setSaveError(null);
    const { content, expectedUpdatedAt } = draft;
    try {
      const saved = await onSave({
        slug,
        title,
        contentHtml: content,
        isPublished: true,
        expectedUpdatedAt,
      });
      draft.markSaved({ content, updatedAt: saved.updatedAt });
      toast.success(`${title} saved.`);
    } catch (error) {
      if (toAppError(error).code === "conflict") setConflictOpen(true);
      else setSaveError(errorText(reportFailure("legal-page.save", error, { slug })));
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  }

  return { draft, save, isSaving, saveError, conflictOpen, setConflictOpen };
}

export function LegalPageEditor(props: LegalPageEditorProps) {
  const { slug, updatedAt } = props;
  const { title, editorDescription } = LEGAL_PAGES[slug];
  const { draft, save, isSaving, saveError, conflictOpen, setConflictOpen } =
    useLegalPageForm(props);

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{editorDescription}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <RichTextEditor
            label={title}
            key={draft.revision}
            content={draft.content}
            onChange={draft.setDraft}
            placeholder={`Write your ${title.toLowerCase()} here...`}
          />

          <FormAlert message={saveError} />
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <LastSave updatedAt={updatedAt} />
            <div className="flex gap-2">
              <PublishedPageLink slug={slug} />
              <Button size="sm" onClick={save} disabled={isSaving || conflictOpen}>
                {isSaving && <Loader2 className="mr-1.5 size-4 animate-spin" aria-hidden />}
                Save
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <ConflictDialog
        title="Another admin edited this page"
        open={conflictOpen}
        onOpenChange={setConflictOpen}
        onLoadLatest={draft.loadLatest}
      />
    </>
  );
}
