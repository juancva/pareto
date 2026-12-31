import { useState } from "react";
import { CheckIcon, StarIcon } from "lucide-react";
import { cn } from "@repo/utils";
import { OptionFilter } from "@/components/data-table/option-filter";
import { Badge } from "@/components/ui/badge";
import { SIGNED_OUT, type TestUserChoice } from "@/lib/dev-toolbar/test-user-choice";
import { TEST_USERS, type TestUser } from "@/lib/dev-toolbar/test-users";
import { ORG_ROLE_LABEL } from "@/lib/organizations/org-roles";
import { ColumnRow, NothingFound, ToolbarColumn } from "./toolbar-column";

interface UsersColumnProps {
  current: TestUserChoice | undefined;
  selected: TestUserChoice;
  onSelect: (choice: TestUserChoice) => void;
}

const CHOICES: readonly TestUserChoice[] = [...TEST_USERS, SIGNED_OUT];
const roleOf = ({ isAppAdmin, memberships, invitation }: TestUser) =>
  isAppAdmin ? "Admin" : ORG_ROLE_LABEL[(memberships[0] ?? invitation)?.orgRole ?? "member"];
const ROLE_OPTIONS = [...new Set(TEST_USERS.map(roleOf))].map((role) => ({
  value: role,
  label: role,
}));

function findChoices(search: string, role: string | null) {
  const wanted = search.trim().toLowerCase();
  return CHOICES.filter((choice) => {
    if (choice === SIGNED_OUT) return !role && SIGNED_OUT.toLowerCase().includes(wanted);
    const { firstName, lastName, email } = choice;
    const isOfRole = !role || roleOf(choice) === role;
    return isOfRole && `${firstName} ${lastName} ${email}`.toLowerCase().includes(wanted);
  });
}

function Person({ user }: { user: TestUser }) {
  const { firstName, lastName, email, note, isPreferred } = user;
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
        <Badge variant="outline">{roleOf(user)}</Badge>
        {note && <span>{note}</span>}
      </span>
    </>
  );
}

interface ChoiceRowProps {
  choice: TestUserChoice;
  isCurrent: boolean;
  isSelected: boolean;
  onSelect: () => void;
}

function ChoiceRow({ choice, isCurrent, isSelected, onSelect }: ChoiceRowProps) {
  return (
    <ColumnRow
      title={choice === SIGNED_OUT ? undefined : choice.email}
      aria-current={isCurrent}
      aria-pressed={isSelected}
      className={cn("h-13", isSelected && "bg-muted")}
      onClick={onSelect}
    >
      {choice === SIGNED_OUT ? (
        <span className="flex-1 text-left font-medium">{SIGNED_OUT}</span>
      ) : (
        <Person user={choice} />
      )}
      <CheckIcon
        aria-label="Current user"
        aria-hidden={!isCurrent}
        className={cn(!isCurrent && "invisible")}
      />
    </ColumnRow>
  );
}

export function UsersColumn({ current, selected, onSelect }: UsersColumnProps) {
  const [search, setSearch] = useState("");
  const [role, setRole] = useState<string | null>(null);
  const choices = findChoices(search, role);

  return (
    <ToolbarColumn
      title="Users"
      searchLabel="Find by name or email"
      search={search}
      onSearch={setSearch}
      isFocusedOnOpen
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
      {choices.map((choice) => (
        <li key={choice === SIGNED_OUT ? SIGNED_OUT : choice.id}>
          <ChoiceRow
            choice={choice}
            isCurrent={choice === current}
            isSelected={choice === selected}
            onSelect={() => onSelect(choice)}
          />
        </li>
      ))}
    </ToolbarColumn>
  );
}
