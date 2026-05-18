"use client";

import { useEffect, useRef, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { RichTextEditor } from "@/components/rich-text-editor";
import { toast } from "@/components/ui/sonner";
import { Eye, Loader2 } from "lucide-react";
import { LegalPageConflictError } from "@pareto/hooks";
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
  /** Initial content + live server content. Updated by parent on Realtime invalidation. */
  initialContent: string;
  /** Latest updated_at from the parent's React Query cache (live, not just initial). */
  updatedAt: string | null;
  /** Resolved from profiles (name, email, or fallback). */
  updatedByName: string | null;
  /** Whether to show the "by {name}" clause in the caption. Default false. */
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
  // savingRef double-submits: setIsSaving is async, so rapid clicks can fire
  // before the state-driven `disabled` lands. Pre-built `disabled={isSaving}`
  // covers happy-path; the ref covers the React batching gap.
  const savingRef = useRef(false);

  const [content, setContent] = useState(initialContent);
  const [expectedUpdatedAt, setExpectedUpdatedAt] = useState<string | null>(updatedAt);
  const [isSaving, setIsSaving] = useState(false);
  const [conflictOpen, setConflictOpen] = useState(false);

  // Re-sync expectedUpdatedAt to the live `updatedAt` prop when the user has
  // not made local edits. Without this, a Realtime push from another admin
  // updates the prop but the stale baseline triggers a spurious conflict on
  // the very next save (even with no local changes). We only sync on a clean
  // editor; if the user has typed, we keep their stale baseline so the
  // conflict guard fires and they get the dialog to choose.
  //
  // Gated on `!isSaving` to avoid mid-flight baseline drift: if a Realtime
  // push arrives between submit and resolve, adopting the broadcast value
  // would race against the in-flight RPC's expected baseline. Also gated on
  // `!conflictOpen`: if a third admin's edit arrives while the conflict
  // dialog is still open, adopting it here would silently swap the baseline
  // and let the user overwrite that third edit they never saw.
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
      // Adopt the new baseline so subsequent saves carry the freshest timestamp.
      setExpectedUpdatedAt(result.updatedAt);
      toast.success(`${label?.title ?? slug} saved successfully.`);
    } catch (err) {
      if (err instanceof LegalPageConflictError) {
        // The RPC includes the live updated_at in the error DETAIL so we
        // can adopt the baseline directly without waiting for Realtime.
        if (err.currentUpdatedAt) {
          setExpectedUpdatedAt(err.currentUpdatedAt);
        }
        setConflictOpen(true);
      } else {
        toast.error(`Failed to save ${label?.title ?? slug}. Please try again.`);
      }
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  }

  function handleConflictResolve() {
    // Replace local edits with the freshest props. expectedUpdatedAt was
    // already adopted from the RPC's DETAIL payload in handleSave, so even
    // if Realtime broadcast was missed the next save uses a fresh baseline.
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
