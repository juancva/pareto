import { ERROR_TEXT } from "@repo/db/errors";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

export function UnavailableUserId({ onClearFilters }: { onClearFilters: () => void }) {
  return (
    <Alert className="max-w-md">
      <AlertTitle>{ERROR_TEXT.user_id_unavailable}</AlertTitle>
      <AlertDescription>
        <p>
          It does not name a user, or its user was deleted. To see the history of a deleted user,
          use the UUID that their audit entries keep.
        </p>
        <Button variant="outline" className="min-h-11" onClick={onClearFilters}>
          Clear filters
        </Button>
      </AlertDescription>
    </Alert>
  );
}
