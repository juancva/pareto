import { Button } from "@/components/ui/button";
import { alertVariants } from "@/components/ui/alert";
import { cn } from "@repo/utils";
import { expectedOf } from "@/lib/dev-toolbar/screens";
import { SIGNED_OUT, type TestUserChoice } from "@/lib/dev-toolbar/test-user-choice";

export type OpenAs = (choice: TestUserChoice, address: string) => void;

export const REFUSED_ROW = cn(
  alertVariants({ variant: "warning" }),
  "-m-px block w-auto p-0 [&_.text-muted-foreground]:text-current",
);

export const TOGGLE_OF_A_REFUSED_ROW =
  "hover:bg-transparent hover:text-current aria-expanded:bg-transparent aria-expanded:text-current dark:hover:bg-transparent";

interface RefusalProps {
  choice: TestUserChoice;
  path: string;
  instead: { label: string; choice: TestUserChoice; path: string } | undefined;
  onOpen: OpenAs;
}

export function Refusal({ choice, path, instead, onOpen }: RefusalProps) {
  return (
    <div className="flex flex-col gap-3">
      <p>{expectedOf(choice, path)}</p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" data-toolbar-row onClick={() => onOpen(choice, path)}>
          {choice === SIGNED_OUT ? "Try signed out" : `Try as ${choice.firstName}`}
        </Button>
        {instead && (
          <Button
            size="sm"
            variant="outline"
            data-toolbar-row
            onClick={() => onOpen(instead.choice, instead.path)}
          >
            {instead.label}
          </Button>
        )}
      </div>
    </div>
  );
}
