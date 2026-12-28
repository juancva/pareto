import Link from "next/link";
import { Building2Icon } from "lucide-react";
import type { PublicResource } from "@repo/utils";

import { usePublicIdOutput } from "@/components/providers/public-id-output-provider";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { PORTAL_ROUTES, organizationRoot } from "@/lib/routes";

interface OrganizationNoticeProps {
  title: string;
  description: string;
  next?: PublicResource & { name: string };
}

export function OrganizationNotice({ title, description, next }: OrganizationNoticeProps) {
  const output = usePublicIdOutput();
  return (
    <Empty className="min-h-full">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Building2Icon aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle role="heading" aria-level={1} className="max-w-full break-words">
          {title}
        </EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button asChild variant={next ? "default" : "outline"} className="min-h-11 max-w-full">
          {next ? (
            <Link href={organizationRoot(next, output)}>
              <span className="truncate">Go to {next.name}</span>
            </Link>
          ) : (
            <Link href={PORTAL_ROUTES.account}>Open my account</Link>
          )}
        </Button>
      </EmptyContent>
    </Empty>
  );
}
