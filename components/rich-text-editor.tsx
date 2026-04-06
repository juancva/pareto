import dynamic from "next/dynamic";
import type { Content } from "@tiptap/react";
import { Skeleton } from "@/components/ui/skeleton";

const MinimalTiptapEditor = dynamic(
  () => import("@/components/ui/minimal-tiptap").then((mod) => mod.MinimalTiptapEditor),
  {
    ssr: false,
    loading: () => <RichTextEditorSkeleton />,
  },
);

function RichTextEditorSkeleton() {
  return (
    <div className="flex flex-col rounded-md border">
      <div className="flex h-12 items-center gap-2 border-b px-2">
        <Skeleton className="h-7 w-20" />
        <Skeleton className="h-7 w-7" />
        <Skeleton className="h-7 w-7" />
        <Skeleton className="h-7 w-7" />
      </div>
      <Skeleton className="h-72 rounded-none rounded-b-md" />
    </div>
  );
}

type RichTextEditorProps = {
  content?: string;
  onChange?: (html: string) => void;
  editable?: boolean;
  placeholder?: string;
  className?: string;
  editorContentClassName?: string;
};

export function RichTextEditor({
  content = "",
  onChange,
  editable = true,
  placeholder,
  className,
  editorContentClassName = "min-h-64 p-4",
}: RichTextEditorProps) {
  return (
    <MinimalTiptapEditor
      value={content}
      onChange={(value: Content) => {
        if (typeof value === "string") {
          onChange?.(value);
        }
      }}
      output="html"
      editable={editable}
      placeholder={placeholder}
      className={className}
      editorContentClassName={editorContentClassName}
    />
  );
}
