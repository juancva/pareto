import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";

export type { VariablePlace } from "@/components/rich-text/variables";

export const RichTextEditor = dynamic(
  () => import("@/components/rich-text/rich-text-surface").then((mod) => mod.RichTextSurface),
  {
    ssr: false,
    loading: () => <RichTextEditorSkeleton />,
  },
);

export const EmailTextEditor = dynamic(
  () => import("@/components/rich-text/email-text-surface").then((mod) => mod.EmailTextSurface),
  {
    ssr: false,
    loading: () => <RichTextEditorSkeleton />,
  },
);

export const VariableLineEditor = dynamic(
  () => import("@/components/rich-text/variable-line").then((mod) => mod.VariableLine),
  { ssr: false, loading: () => <Skeleton className="h-5 w-40" /> },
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
