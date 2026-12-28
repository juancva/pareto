"use client";

import { useRef, useState } from "react";
import { Eye, Loader2 } from "lucide-react";
import { errorText, toAppError } from "@repo/db/errors";
import { ConflictDialog } from "@/components/admin/conflict-dialog";
import { LastUpdatedCaption } from "@/components/last-updated-caption";
import { FormAlert } from "@/components/form-alert";
import { RichTextEditor } from "@/components/rich-text-editor";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/components/ui/sonner";
import { reportFailure } from "@/lib/errors/report-failure";
import { useLegalPageDraft } from "@/lib/hooks/use-legal-page-draft";
import type { LegalPageInput } from "@/lib/hooks/use-save-legal-page";

type LegalSlug = LegalPageInput["slug"];

interface LegalPageEditorProps {
  slug: LegalSlug;
  initialContent: string;
  updatedAt: string | null;
  onSave: (data: LegalPageInput) => Promise<{ updatedAt: string }>;
}

const SLUG_LABELS: Record<LegalSlug, { title: string; description: string }> = {
  terms: {
    title: "Terms of Service",
    description: "Define the terms and conditions for using your application.",
  },
  privacy: {
    title: "Privacy Policy",
    description: "Describe how your application collects, uses, and protects user data.",
  },
};

function PublishedPageLink({ slug }: { slug: LegalSlug }) {
  return (
    <Button variant="outline" size="sm" asChild>
      <a
        href={`/legal/${slug}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`View published page: ${SLUG_LABELS[slug].title} (opens in new tab)`}
      >
        <Eye className="mr-1.5 size-4" aria-hidden />
        View published page
      </a>
    </Button>
  );
}

function useLegalPageForm({ slug, initialContent, updatedAt, onSave }: LegalPageEditorProps) {
  const { title } = SLUG_LABELS[slug];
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
  const { title, description } = SLUG_LABELS[slug];
  const { draft, save, isSaving, saveError, conflictOpen, setConflictOpen } =
    useLegalPageForm(props);

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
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
            <LastUpdatedCaption
              updatedAt={updatedAt}
              showBy={false}
              mode="absolute"
              absolutePreset="datetime"
            />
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
