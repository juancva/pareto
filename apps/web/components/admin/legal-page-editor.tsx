"use client";

import { useRef, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { RichTextEditor } from "@/components/rich-text-editor";
import { toast } from "@/components/ui/sonner";
import { Eye, Loader2 } from "lucide-react";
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

function isConflictError(err: unknown): boolean {
  if (err && typeof err === "object" && "code" in err) {
    return (err as { code?: unknown }).code === "conflict";
  }
  return false;
}

export function LegalPageEditor({
  slug,
  initialContent,
  updatedAt,
  updatedByName,
  showUpdatedBy = false,
  onSave,
}: LegalPageEditorProps) {
  const [content, setContent] = useState(initialContent);
  const [expectedUpdatedAt, setExpectedUpdatedAt] = useState<string | null>(updatedAt);
  const [isSaving, setIsSaving] = useState(false);
  const [conflictOpen, setConflictOpen] = useState(false);
  const savingRef = useRef(false);

  const label = SLUG_LABELS[slug];

  async function handleSave() {
    // S13: double-submit guard. setIsSaving is async; rapid clicks can fire
    // before the state-driven `disabled` lands.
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
      if (isConflictError(err)) {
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
    // The realtime invalidation has already updated the parent's data, so the
    // current props reflect the latest server state. Replace local edits with it.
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
              <Button
                variant="outline"
                size="sm"
                onClick={() => window.open(`/legal/${slug}`, "_blank")}
              >
                <Eye className="mr-1.5 size-4" />
                Preview
              </Button>

              <Button size="sm" onClick={handleSave} disabled={isSaving}>
                {isSaving && <Loader2 className="mr-1.5 size-4 animate-spin" />}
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
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction onClick={handleConflictResolve}>Load latest</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
