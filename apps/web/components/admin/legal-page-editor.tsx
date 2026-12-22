"use client";

import { useEffect, useRef, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { RichTextEditor } from "@/components/rich-text-editor";
import { toast } from "@/components/ui/sonner";
import { Eye, Loader2 } from "lucide-react";
import { errorText } from "@repo/db/errors";
import { LegalPageConflictError } from "@repo/hooks";
import { reportFailure } from "@/lib/errors/report-failure";
import { LastUpdatedCaption } from "@/components/last-updated-caption";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type LegalPageEditorProps = {
  slug: "terms" | "privacy";
  initialContent: string;
  updatedAt: string | null;
  updatedByName: string | null;
  showUpdatedBy?: boolean;
  onSave: (data: {
    slug: "terms" | "privacy";
    title: string;
    contentHtml: string;
    isPublished: boolean;
    expectedUpdatedAt: string | null;
  }) => Promise<{ updatedAt: string }>;
};

const SLUG_LABELS: Record<string, { title: string; description: string }> = {
  terms: {
    title: "Terms of Service",
    description: "Define the terms and conditions for using your application.",
  },
  privacy: {
    title: "Privacy Policy",
    description: "Describe how your application collects, uses, and protects user data.",
  },
};

export function LegalPageEditor({
  slug,
  initialContent,
  updatedAt,
  updatedByName,
  showUpdatedBy = false,
  onSave,
}: LegalPageEditorProps) {
  const savingRef = useRef(false);

  const [content, setContent] = useState(initialContent);
  const [expectedUpdatedAt, setExpectedUpdatedAt] = useState<string | null>(updatedAt);
  const [isSaving, setIsSaving] = useState(false);
  const [conflictOpen, setConflictOpen] = useState(false);

  useEffect(() => {
    if (!isSaving && !conflictOpen && content === initialContent) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- reset editor baseline on prop change when clean
      setExpectedUpdatedAt(updatedAt);
    }
  }, [updatedAt, content, initialContent, isSaving, conflictOpen]);

  const label = SLUG_LABELS[slug];

  async function handleSave() {
    if (savingRef.current) return;
    savingRef.current = true;
    setIsSaving(true);
    try {
      const result = await onSave({
        slug,
        title: label?.title ?? slug,
        contentHtml: content,
        isPublished: true,
        expectedUpdatedAt,
      });
      setExpectedUpdatedAt(result.updatedAt);
      toast.success(`${label?.title ?? slug} saved successfully.`);
    } catch (err) {
      if (err instanceof LegalPageConflictError) {
        if (err.currentUpdatedAt) {
          setExpectedUpdatedAt(err.currentUpdatedAt);
        }
        setConflictOpen(true);
      } else {
        toast.error(errorText(reportFailure("legal-page.save", err, { slug })));
      }
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  }

  function handleConflictResolve() {
    setContent(initialContent);
    setExpectedUpdatedAt(updatedAt);
    setConflictOpen(false);
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>{label?.title}</CardTitle>
          <CardDescription>{label?.description}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <RichTextEditor
            content={content}
            onChange={setContent}
            placeholder={`Write your ${label?.title?.toLowerCase() ?? "legal page"} here...`}
          />

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <LastUpdatedCaption
              updatedAt={updatedAt}
              updatedByName={updatedByName}
              showBy={showUpdatedBy}
              mode="auto"
              absolutePreset="datetime"
            />

            <div className="flex gap-2">
              <Button variant="outline" size="sm" asChild>
                <a
                  href={`/legal/${slug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Preview ${label?.title ?? slug} (opens in new tab)`}
                >
                  <Eye className="mr-1.5 size-4" aria-hidden />
                  Preview
                </a>
              </Button>

              <Button size="sm" onClick={handleSave} disabled={isSaving || conflictOpen}>
                {isSaving && <Loader2 className="mr-1.5 size-4 animate-spin" aria-hidden />}
                Save
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <AlertDialog open={conflictOpen} onOpenChange={setConflictOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Another admin edited this page</AlertDialogTitle>
            <AlertDialogDescription>
              Someone else saved changes while you were editing. Loading the latest version will
              replace your in-progress edits. You can keep editing and try again later if you want
              to compare first.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel autoFocus>Keep editing</AlertDialogCancel>
            <AlertDialogAction onClick={handleConflictResolve}>Load latest</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
