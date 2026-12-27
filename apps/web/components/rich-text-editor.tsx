import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";

const RichTextSurface = dynamic(
  () => import("@/components/rich-text/rich-text-surface").then((mod) => mod.RichTextSurface),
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
  placeholder?: string;
};

export function RichTextEditor({ content = "", onChange, placeholder }: RichTextEditorProps) {
  return <RichTextSurface content={content} onChange={onChange} placeholder={placeholder} />;
}
