import type { ReactNode } from "react";
import { cn } from "@repo/utils";

interface AuthStepProps {
  title: string;
  isTitleHidden?: boolean;
  description?: ReactNode;
  announcesDescription?: boolean;
  children?: ReactNode;
}

export function AuthStep({
  title,
  isTitleHidden = false,
  description,
  announcesDescription = false,
  children,
}: AuthStepProps) {
  return (
    <div className="flex flex-col gap-6">
      <div className={cn("flex flex-col gap-2", isTitleHidden && "sr-only")}>
        <h1 className="text-2xl font-semibold tracking-tight wrap-anywhere">{title}</h1>
        {description && (
          <div
            role={announcesDescription ? "status" : undefined}
            className="text-muted-foreground text-sm wrap-anywhere"
          >
            {description}
          </div>
        )}
      </div>
      {children}
    </div>
  );
}
