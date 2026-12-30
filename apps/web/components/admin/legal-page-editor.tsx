"use client";

import { Eye, History } from "lucide-react";
import { ConflictDialog } from "@/components/conflict-dialog";
import { FormAlert } from "@/components/form-alert";
import { RichTextEditor } from "@/components/rich-text-editor";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/components/ui/sonner";
import { LocalDateTime } from "@/components/viewer-time";
import { useLegalPageDraft } from "@/lib/hooks/use-legal-page-draft";
import { useSaveFailure } from "@/lib/hooks/use-save-failure";
import { useSaveLegalPage } from "@/lib/hooks/use-save-legal-page";
import { LEGAL_PAGES, legalPath, type LegalSlug } from "@/lib/legal/legal-pages";

interface LegalPageEditorProps {
  slug: LegalSlug;
  initialContent: string;
  updatedAt: string | null;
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

function useLegalPageForm({ slug, initialContent, updatedAt }: LegalPageEditorProps) {
  const { title } = LEGAL_PAGES[slug];
  const { mutateAsync, isPending, error } = useSaveLegalPage();
  const draft = useLegalPageDraft(slug, { content: initialContent, updatedAt });

  async function save() {
    const { content, expectedUpdatedAt } = draft;
    const edit = { slug, contentHtml: content, expectedUpdatedAt };
    draft.setSaving(true);
    const saved = await mutateAsync(edit).catch(() => null);
    if (!saved) return draft.setSaving(false);
    draft.markSaved(content, saved);
    toast.success(`${title} saved.`);
  }

  return { draft, save, isSaving: isPending, ...useSaveFailure(error) };
}

export function LegalPageEditor(props: LegalPageEditorProps) {
  const { slug, updatedAt } = props;
  const { title, editorDescription } = LEGAL_PAGES[slug];
  const { draft, save, isSaving, message, conflict } = useLegalPageForm(props);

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

          <FormAlert message={message} />
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <LastSave updatedAt={updatedAt} />
            <div className="flex gap-2">
              <PublishedPageLink slug={slug} />
              <Button size="sm" onClick={save} disabled={isSaving || conflict.open}>
                {isSaving ? "Saving..." : "Save"}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <ConflictDialog
        title="Another admin edited this page"
        {...conflict}
        onLoadLatest={draft.loadLatest}
      />
    </>
  );
}
