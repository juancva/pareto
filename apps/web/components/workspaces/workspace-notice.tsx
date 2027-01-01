import Link from "next/link";
import { Building2Icon } from "lucide-react";
import type { MyWorkspace } from "@repo/hooks";

import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/empty-state";
import { PORTAL_ROUTES, workspaceRoot } from "@/lib/routes";

interface WorkspaceNoticeProps {
  title: string;
  description: string;
  next?: Pick<MyWorkspace, "publicId" | "name">;
}

export function WorkspaceNotice({ title, description, next }: WorkspaceNoticeProps) {
  return (
    <EmptyState
      className="min-h-full"
      icon={Building2Icon}
      title={title}
      description={description}
      isPageHeading
    >
      <Button asChild variant={next ? "default" : "outline"} className="max-w-full">
        {next ? (
          <Link href={workspaceRoot(next.publicId)}>
            <span className="truncate">Go to {next.name}</span>
          </Link>
        ) : (
          <Link href={PORTAL_ROUTES.account}>Open my account</Link>
        )}
      </Button>
    </EmptyState>
  );
}
