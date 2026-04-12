import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { RichTextEditor } from "@/components/rich-text-editor";
import { HtmlRenderer } from "@/components/html-renderer";
import { toast } from "@/components/ui/sonner";
import { Eye, Loader2 } from "lucide-react";
import { LastUpdatedCaption } from "@/components/last-updated-caption";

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
    content_html: string;
    is_published: boolean;
  }) => Promise<void>;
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
  const [content, setContent] = useState(initialContent);
  const [isSaving, setIsSaving] = useState(false);

  const label = SLUG_LABELS[slug];

  async function handleSave() {
    setIsSaving(true);
    try {
      await onSave({
        slug,
        title: label?.title ?? slug,
        content_html: content,
        is_published: true,
      });
      toast.success(`${label?.title ?? slug} saved successfully.`);
    } catch {
      toast.error(`Failed to save ${label?.title ?? slug}. Please try again.`);
    } finally {
      setIsSaving(false);
    }
  }

  return (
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
            <Dialog>
              <DialogTrigger asChild>
                <Button variant="outline" size="sm">
                  <Eye className="mr-1.5 size-4" />
                  Preview
                </Button>
              </DialogTrigger>
              <DialogContent className="max-h-[70vh] max-w-2xl overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>Preview: {label?.title}</DialogTitle>
                </DialogHeader>
                <HtmlRenderer html={content} />
              </DialogContent>
            </Dialog>

            <Button size="sm" onClick={handleSave} disabled={isSaving}>
              {isSaving && <Loader2 className="mr-1.5 size-4 animate-spin" />}
              Save
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
