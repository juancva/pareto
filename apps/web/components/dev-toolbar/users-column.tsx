import { useState } from "react";
import { CheckIcon, SearchIcon, StarIcon } from "lucide-react";
import { cn } from "@repo/utils";
import { OptionFilter } from "@/components/data-table/option-filter";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TEST_USERS, type TestUser } from "@/lib/dev-toolbar/test-users";
import { SIGNED_OUT, type TestUserChoice } from "@/lib/dev-toolbar/use-change-user";

interface UsersColumnProps {
  currentEmail: string | null;
  isChanging: boolean;
  onChoose: (choice: TestUserChoice) => void;
}

type Role = TestUser["role"];

const PREFERRED_FIRST = [
  ...TEST_USERS.filter(({ isPreferred }) => isPreferred),
  ...TEST_USERS.filter(({ isPreferred }) => !isPreferred),
];
const CHOICES: readonly TestUserChoice[] = [...PREFERRED_FIRST, SIGNED_OUT];
const ROLE_OPTIONS = [...new Set(TEST_USERS.map(({ role }) => role))].map((role) => ({
  value: role,
  label: role,
}));

function findChoices(search: string, role: Role | null) {
  const wanted = search.trim().toLowerCase();
  return CHOICES.filter((choice) => {
    if (choice === SIGNED_OUT) return !role && SIGNED_OUT.toLowerCase().includes(wanted);
    const { firstName, lastName, email } = choice;
    const isOfRole = !role || choice.role === role;
    return isOfRole && `${firstName} ${lastName} ${email}`.toLowerCase().includes(wanted);
  });
}

function Person({ firstName, lastName, email, role, note, isPreferred }: TestUser) {
  return (
    <>
      <span className="grid min-w-0 flex-1 text-left leading-tight">
        <span className="flex min-w-0 items-center gap-2 font-medium">
          <span className="truncate">{`${firstName} ${lastName}`}</span>
          {isPreferred && (
            <StarIcon aria-label="Preferred" className="text-muted-foreground fill-current" />
          )}
        </span>
        <span className="text-muted-foreground truncate text-xs">{email}</span>
      </span>
      <span className="text-muted-foreground flex flex-col items-end gap-0.5 text-xs">
        <Badge variant="outline">{role}</Badge>
        {note && <span>{note}</span>}
      </span>
    </>
  );
}

interface ChoiceRowProps extends Pick<UsersColumnProps, "isChanging" | "onChoose"> {
  choice: TestUserChoice;
  isCurrent: boolean;
}

function ChoiceRow({ choice, isCurrent, isChanging, onChoose }: ChoiceRowProps) {
  return (
    <Button
      variant="ghost"
      title={choice === SIGNED_OUT ? undefined : choice.email}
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
  );
}

export function UsersColumn({ currentEmail, isChanging, onChoose }: UsersColumnProps) {
  const [search, setSearch] = useState("");
  const [role, setRole] = useState<Role | null>(null);
  const choices = findChoices(search, role);

  return (
    <section aria-label="Users" className="flex min-w-0 flex-col gap-3 pt-4">
      <div className="flex h-8 items-center justify-between gap-3 px-4">
        <p className="font-medium">Users</p>
        <OptionFilter
          label="Filter by role"
          allLabel="All roles"
          value={role}
          options={ROLE_OPTIONS}
          onChange={setRole}
          className="w-auto data-[size=default]:h-8"
        />
      </div>
      <div className="relative mx-4">
        <SearchIcon className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
        <Input
          autoFocus
          aria-label="Find by name or email"
          placeholder="Find by name or email"
          className="h-8 pl-10"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>
      <ul className="flex h-52 flex-col gap-1 overflow-y-auto px-4 pb-4 sm:h-101">
        {choices.length === 0 && (
          <li className="text-muted-foreground p-3 text-sm">No user with that name.</li>
        )}
        {choices.map((choice) => {
          const email = choice === SIGNED_OUT ? null : choice.email;
          return (
            <li key={email ?? SIGNED_OUT}>
              <ChoiceRow
                choice={choice}
                isCurrent={email === currentEmail}
                isChanging={isChanging}
                onChoose={onChoose}
              />
            </li>
          );
        })}
      </ul>
    </section>
  );
}
