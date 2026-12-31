import dynamic from "next/dynamic";
import { cn } from "@repo/utils";
import { SHOWN_LATE } from "@/components/late-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

export type { VariablePlace } from "@/components/rich-text/variables";

export const RichTextEditor = dynamic(
  () => import("@/components/rich-text/rich-text-surface").then((mod) => mod.RichTextSurface),
  {
    ssr: false,
    loading: () => <RichTextEditorSkeleton />,
  },
);

const loadEmailText = () =>
  import("@/components/rich-text/email-text-surface").then((mod) => mod.EmailTextSurface);
const loadVariableLine = () =>
  import("@/components/rich-text/variable-line").then((mod) => mod.VariableLine);

export const preloadEmailEditor = () => Promise.allSettled([loadEmailText(), loadVariableLine()]);

export const EmailTextEditor = dynamic(loadEmailText, {
  ssr: false,
  loading: () => <RichTextEditorSkeleton />,
});

export const VariableLineEditor = dynamic(loadVariableLine, {
  ssr: false,
  loading: () => (
    <div className={SHOWN_LATE}>
      <Skeleton className="h-5 w-40" />
    </div>
  ),
});

function RichTextEditorSkeleton() {
  return (
    <div className={cn("flex flex-col rounded-md border", SHOWN_LATE)}>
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
