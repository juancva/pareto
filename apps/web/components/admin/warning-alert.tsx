import type { ReactNode } from "react";
import { TriangleAlert } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

interface WarningAlertProps {
  children: ReactNode;
  action?: { label: string; isDisabled?: boolean; onClick: () => void };
}

export function WarningAlert({ children, action }: WarningAlertProps) {
  return (
    <Alert>
      <TriangleAlert aria-hidden="true" />
      <AlertDescription>{children}</AlertDescription>
      {action && (
        <Button
          type="button"
          variant="outline"
          className="col-start-2 mt-2 justify-self-start"
          disabled={action.isDisabled}
          onClick={action.onClick}
        >
          {action.label}
        </Button>
      )}
    </Alert>
  );
}
