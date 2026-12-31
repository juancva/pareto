import { CheckIcon } from "lucide-react";
import { cn } from "@repo/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TEST_USERS, type TestUser } from "@/lib/dev-toolbar/test-users";
import { SIGNED_OUT, type TestUserChoice } from "@/lib/dev-toolbar/use-change-user";

interface UsersColumnProps {
  currentEmail: string | null;
  isChanging: boolean;
  onChoose: (choice: TestUserChoice) => void;
}

const CHOICES: readonly TestUserChoice[] = [...TEST_USERS, SIGNED_OUT];

function Person({ firstName, lastName, email, role, note }: TestUser) {
  return (
    <>
      <span className="grid min-w-0 flex-1 text-left leading-tight">
        <span className="truncate font-medium">{`${firstName} ${lastName}`}</span>
        <span className="text-muted-foreground truncate text-xs">{email}</span>
      </span>
      <span className="text-muted-foreground flex flex-col items-end gap-0.5 text-xs">
        <Badge variant="outline">{role}</Badge>
        {note && <span className="hidden sm:inline">{note}</span>}
      </span>
    </>
  );
}

export function UsersColumn({ currentEmail, isChanging, onChoose }: UsersColumnProps) {
  return (
    <section aria-label="Users" className="flex min-w-0 flex-col gap-3 pt-4">
      <p className="flex h-8 items-center px-4 font-medium">Users</p>
      <ul className="flex flex-col gap-1 px-4 pb-4">
        {CHOICES.map((choice) => {
          const email = choice === SIGNED_OUT ? null : choice.email;
          const isCurrent = email === currentEmail;
          return (
            <li key={email ?? SIGNED_OUT}>
              <Button
                variant="ghost"
                title={email ?? undefined}
                disabled={isChanging}
                aria-current={isCurrent}
                className={cn("h-13 w-full gap-3 px-3 font-normal", isCurrent && "bg-muted")}
                onClick={() => onChoose(choice)}
              >
                {choice === SIGNED_OUT ? (
                  <span className="flex-1 text-left font-medium">{SIGNED_OUT}</span>
                ) : (
                  <Person {...choice} />
                )}
                <CheckIcon
                  aria-label="Current user"
                  aria-hidden={!isCurrent}
                  className={cn(!isCurrent && "invisible")}
                />
              </Button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
