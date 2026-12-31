import { useState } from "react";
import { ChevronRightIcon, StarIcon } from "lucide-react";
import { cn } from "@repo/utils";
import { OptionFilter } from "@/components/data-table/option-filter";
import { Badge } from "@/components/ui/badge";
import { roleOf } from "@/lib/dev-toolbar/role-of";
import { SIGNED_OUT, type TestUserChoice } from "@/lib/dev-toolbar/test-user-choice";
import { TEST_USERS } from "@/lib/dev-toolbar/test-users";
import { NothingFound, StepRow, ToolbarStep } from "./toolbar-step";

const CHOICES: readonly TestUserChoice[] = [...TEST_USERS, SIGNED_OUT];
const ROLE_OPTIONS = [...new Set(TEST_USERS.map(roleOf))].map((role) => ({
  value: role,
  label: role,
}));

const isPreferred = (choice: TestUserChoice) => choice !== SIGNED_OUT && choice.isPreferred;

function findChoices(search: string, role: string | null) {
  const wanted = search.trim().toLowerCase();
  return CHOICES.filter((choice) => {
    if (choice === SIGNED_OUT) return !role && SIGNED_OUT.toLowerCase().includes(wanted);
    const { firstName, lastName, email } = choice;
    const isOfRole = !role || roleOf(choice) === role;
    return isOfRole && `${firstName} ${lastName} ${email}`.toLowerCase().includes(wanted);
  });
}

interface ChoiceRowProps {
  choice: TestUserChoice;
  isCurrent: boolean;
  onChoose: () => void;
}

function ChoiceRow({ choice, isCurrent, onChoose }: ChoiceRowProps) {
  const user = choice === SIGNED_OUT ? undefined : choice;
  const detail = isCurrent ? "Current user" : user?.email;
  return (
    <li>
      <StepRow
        title={user?.email}
        aria-current={isCurrent}
        className={cn("h-13", isCurrent && "bg-muted")}
        onClick={onChoose}
      >
        <span className="grid min-w-0 flex-1 text-left leading-tight">
          <span className="flex min-w-0 items-center gap-2 font-medium">
            <span className="truncate">
              {user ? `${user.firstName} ${user.lastName}` : SIGNED_OUT}
            </span>
            {isPreferred(choice) && (
              <StarIcon aria-label="Preferred" className="text-muted-foreground fill-current" />
            )}
          </span>
          {detail && <span className="text-muted-foreground truncate text-xs">{detail}</span>}
        </span>
        {user && (
          <span className="text-muted-foreground flex flex-col items-end gap-0.5 text-xs">
            <Badge variant="outline">{roleOf(user)}</Badge>
            {user.note && <span>{user.note}</span>}
          </span>
        )}
        <ChevronRightIcon className="text-muted-foreground" />
      </StepRow>
    </li>
  );
}

interface UsersStepProps {
  current: TestUserChoice | undefined;
  onChoose: (choice: TestUserChoice) => void;
}

export function UsersStep({ current, onChoose }: UsersStepProps) {
  const [search, setSearch] = useState("");
  const [role, setRole] = useState<string | null>(null);
  const choices = findChoices(search, role);
  const others = choices.filter((choice) => choice !== current);
  const groups = [
    { name: "Preferred", choices: others.filter(isPreferred) },
    { name: "Others", choices: others.filter((choice) => !isPreferred(choice)) },
  ].filter((group) => group.choices.length > 0);

  return (
    <ToolbarStep
      title="Choose a user"
      searchLabel="Find by name or email"
      search={search}
      onSearch={setSearch}
      filter={
        <OptionFilter
          label="Filter by role"
          allLabel="All roles"
          value={role}
          options={ROLE_OPTIONS}
          onChange={setRole}
          className="w-auto data-[size=default]:h-8"
        />
      }
    >
      {choices.length === 0 && <NothingFound>No user with that name.</NothingFound>}
      {current && choices.includes(current) && (
        <ChoiceRow choice={current} isCurrent onChoose={() => onChoose(current)} />
      )}
      {groups.map(({ name, choices: inGroup }) => (
        <li key={name}>
          <p className="text-muted-foreground px-3 py-1 text-xs font-medium">{name}</p>
          <ul aria-label={name} className="flex flex-col gap-1">
            {inGroup.map((choice) => (
              <ChoiceRow
                key={choice === SIGNED_OUT ? SIGNED_OUT : choice.id}
                choice={choice}
                isCurrent={false}
                onChoose={() => onChoose(choice)}
              />
            ))}
          </ul>
        </li>
      ))}
    </ToolbarStep>
  );
}
