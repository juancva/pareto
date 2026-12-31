import { personName, type Person } from "@repo/utils";
import { RowButton } from "@/components/row-button";
import { UserAvatar, type PersonWithAvatar } from "@/components/user-avatar";

interface PersonNameProps {
  person: Person;
  isViewer?: boolean;
  badgeBelowSm?: React.ReactNode;
  onOpen?: () => void;
}

export function PersonName({ person, isViewer, badgeBelowSm, onOpen }: PersonNameProps) {
  const { email } = person;
  const name = personName(person);
  return (
    <div className="flex min-w-0 flex-col items-start max-sm:whitespace-normal">
      <span className="text-sm font-medium wrap-anywhere">
        {onOpen ? <RowButton onClick={onOpen}>{name}</RowButton> : name}
        {isViewer && <span className="text-muted-foreground font-normal"> (you)</span>}
      </span>
      {name !== email && (
        <span className="text-muted-foreground text-xs wrap-anywhere">{email}</span>
      )}
      {badgeBelowSm && <div className="pt-1 sm:hidden">{badgeBelowSm}</div>}
    </div>
  );
}

export function PersonCell({
  person,
  ...name
}: Omit<PersonNameProps, "person"> & { person: PersonWithAvatar }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <UserAvatar person={person} size="sm" />
      <PersonName person={person} {...name} />
    </div>
  );
}
