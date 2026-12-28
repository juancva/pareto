import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

export function UnavailableUserId({ onClearFilters }: { onClearFilters: () => void }) {
  return (
    <Alert className="max-w-md">
      <AlertTitle>This user ID is not available</AlertTitle>
      <AlertDescription>
        <p>
          It is wrong, or its user was deleted. To see the history of a deleted user, use the UUID
          that their audit entries keep.
        </p>
        <Button variant="outline" size="sm" onClick={onClearFilters}>
          Clear filters
        </Button>
      </AlertDescription>
    </Alert>
  );
}
