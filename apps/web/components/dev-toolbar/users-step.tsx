import { useState } from "react";
import { LockIcon, StarIcon } from "lucide-react";
import { cn } from "@repo/utils";
import { OptionFilter } from "@/components/data-table/option-filter";
import { Badge } from "@/components/ui/badge";
import { roleOf } from "@/lib/dev-toolbar/role-of";
import { firstScreenOf, isRefused, nameOf } from "@/lib/dev-toolbar/screens";
import { SIGNED_OUT, type TestUserChoice } from "@/lib/dev-toolbar/test-user-choice";
import { TEST_USERS } from "@/lib/dev-toolbar/test-users";
import { type OpenAs, Refusal, REFUSED_ROW, TOGGLE_OF_A_REFUSED_ROW } from "./refusal";
import { changeInView, NothingFound, StepRow, ToolbarStep } from "./toolbar-step";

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

function firstPageOf(choice: TestUserChoice) {
  const screen = firstScreenOf(choice);
  return screen && { label: `Open ${nameOf(screen)}`, choice, path: screen.path };
}

interface NameOfChoiceProps {
  choice: TestUserChoice;
  detail: string | undefined;
}

function NameOfChoice({ choice, detail }: NameOfChoiceProps) {
  return (
    <span className="grid min-w-0 flex-1 text-left leading-tight">
      <span className="flex min-w-0 items-center gap-2 font-medium">
        <span className="truncate">
          {choice === SIGNED_OUT ? SIGNED_OUT : `${choice.firstName} ${choice.lastName}`}
        </span>
        {isPreferred(choice) && (
          <StarIcon aria-label="Preferred" className="text-muted-foreground fill-current" />
        )}
      </span>
      {detail && <span className="text-muted-foreground truncate text-xs">{detail}</span>}
    </span>
  );
}

interface ChoiceRowProps {
  choice: TestUserChoice;
  address: string;
  isCurrent: boolean;
  isExplained: boolean;
  onExplain: () => void;
  onOpen: OpenAs;
}

function ChoiceRow({ choice, address, isCurrent, isExplained, onExplain, onOpen }: ChoiceRowProps) {
  const user = choice === SIGNED_OUT ? undefined : choice;
  const isLocked = !isCurrent && isRefused(choice, address);
  return (
    <li className={cn("rounded-lg", isExplained && REFUSED_ROW)}>
      <StepRow
        title={user?.email}
        aria-current={isCurrent}
        aria-expanded={isLocked ? isExplained : undefined}
        className={cn("h-13", isCurrent && "bg-muted", isExplained && TOGGLE_OF_A_REFUSED_ROW)}
        onClick={(event) => (isLocked ? changeInView(event, onExplain) : onOpen(choice, address))}
      >
        <NameOfChoice choice={choice} detail={isCurrent ? "Current user" : user?.email} />
        {user && (
          <span className="text-muted-foreground flex flex-col items-end gap-0.5 text-xs">
            <Badge variant="outline">{roleOf(user)}</Badge>
            {user.note && <span>{user.note}</span>}
          </span>
        )}
        {isLocked ? (
          <LockIcon aria-label="No access to this page" className="text-muted-foreground" />
        ) : (
          <span className="size-4 shrink-0" />
        )}
      </StepRow>
      {isExplained && (
        <div className="px-2 pb-3">
          <Refusal choice={choice} path={address} instead={firstPageOf(choice)} onOpen={onOpen} />
        </div>
      )}
    </li>
  );
}

interface UsersStepProps {
  current: TestUserChoice | undefined;
  address: string;
  onOpen: OpenAs;
}

export function UsersStep({ current, address, onOpen }: UsersStepProps) {
  const [search, setSearch] = useState("");
  const [role, setRole] = useState<string | null>(null);
  const [explained, setExplained] = useState<TestUserChoice | null>(null);
  const choices = findChoices(search, role);
  const others = choices.filter((choice) => choice !== current);
  const groups = [
    { name: "Preferred", choices: others.filter(isPreferred) },
    { name: "Others", choices: others.filter((choice) => !isPreferred(choice)) },
  ].filter((group) => group.choices.length > 0);
  const rowOf = (choice: TestUserChoice) => (
    <ChoiceRow
      key={choice === SIGNED_OUT ? SIGNED_OUT : choice.id}
      choice={choice}
      address={address}
      isCurrent={choice === current}
      isExplained={choice === explained}
      onExplain={() => setExplained(choice === explained ? null : choice)}
      onOpen={onOpen}
    />
  );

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
          className="w-auto"
        />
      }
    >
      {choices.length === 0 && <NothingFound>No user with that name.</NothingFound>}
      {current && choices.includes(current) && rowOf(current)}
      {groups.map(({ name, choices: inGroup }) => (
        <li key={name}>
          <p className="text-muted-foreground px-2 py-1 text-xs font-medium">{name}</p>
          <ul aria-label={name} className="flex flex-col gap-1">
            {inGroup.map(rowOf)}
          </ul>
        </li>
      ))}
    </ToolbarStep>
  );
}
