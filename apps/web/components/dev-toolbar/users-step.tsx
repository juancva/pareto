import { type ReactNode, useState } from "react";
import { LockIcon, StarIcon } from "lucide-react";
import { cn } from "@repo/utils";
import { Badge } from "@/components/ui/badge";
import { roleOf } from "@/lib/dev-toolbar/role-of";
import { firstScreenOf, isRefused, nameOf } from "@/lib/dev-toolbar/screens";
import { SIGNED_OUT, type TestUserChoice } from "@/lib/dev-toolbar/test-user-choice";
import { TEST_USERS, type TestUser } from "@/lib/dev-toolbar/test-users";
import { type OpenAs, Refusal, REFUSED_ROW, TOGGLE_OF_A_REFUSED_ROW } from "./refusal";
import { changeInView, NothingFound, StepRow, StepSearch, ToolbarStep } from "./toolbar-step";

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
        {choice !== SIGNED_OUT && choice.isPreferred && (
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
        <NameOfChoice choice={choice} detail={user?.email} />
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

function Group({ name, children }: { name: string; children: ReactNode }) {
  return (
    <li className="border-b py-3 first:pt-0 last:border-b-0">
      <p className="text-muted-foreground px-5 pb-1 text-xs font-medium">{name}</p>
      <ul aria-label={name} className="flex flex-col gap-1 px-3">
        {children}
      </ul>
    </li>
  );
}

interface OthersProps {
  users: readonly TestUser[];
  rowOf: (user: TestUser) => ReactNode;
}

function Others({ users, rowOf }: OthersProps) {
  const [search, setSearch] = useState("");
  const wanted = search.trim().toLowerCase();
  const found = users.filter(({ firstName, lastName, email }) =>
    `${firstName} ${lastName} ${email}`.toLowerCase().includes(wanted),
  );
  return (
    <Group name="Others">
      <li className="px-2 py-1">
        <StepSearch label="Find another user" search={search} onSearch={setSearch} />
      </li>
      {wanted === "" ? (
        <li className="text-muted-foreground px-2 text-xs">
          {users.length} more. Type a name or an email.
        </li>
      ) : (
        found.map(rowOf)
      )}
      {found.length === 0 && <NothingFound>Nobody else has that name or email.</NothingFound>}
    </Group>
  );
}

interface UsersStepProps {
  current: TestUserChoice | undefined;
  address: string;
  onOpen: OpenAs;
}

export function UsersStep({ current, address, onOpen }: UsersStepProps) {
  const [explained, setExplained] = useState<TestUserChoice | null>(null);
  const notCurrent = TEST_USERS.filter((user) => user !== current);
  const preferred = notCurrent.filter((user) => user.isPreferred);
  const others = notCurrent.filter((user) => !user.isPreferred);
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
    <ToolbarStep title="Choose a user">
      <ul className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        {current && <Group name="Current">{rowOf(current)}</Group>}
        {preferred.length > 0 && <Group name="Preferred">{preferred.map(rowOf)}</Group>}
        {others.length > 0 && <Others users={others} rowOf={rowOf} />}
      </ul>
      {current !== SIGNED_OUT && <ul className="border-t px-3 py-2">{rowOf(SIGNED_OUT)}</ul>}
    </ToolbarStep>
  );
}
