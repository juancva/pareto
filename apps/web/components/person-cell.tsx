import type { ReactNode } from "react";
import { personName, type Person } from "@repo/utils";
import { RowButton } from "@/components/row-button";
import { UserAvatar, type PersonWithAvatar } from "@/components/user-avatar";

interface PersonNameProps {
  person: Person;
  isViewer?: boolean;
  onOpen?: () => void;
  children?: ReactNode;
}

export function PersonName({ person, isViewer, onOpen, children }: PersonNameProps) {
  const { email } = person;
  const name = personName(person);
  return (
    <div className="flex min-w-0 flex-col items-start whitespace-normal">
      <span className="text-sm font-medium wrap-anywhere">
        {onOpen ? <RowButton onClick={onOpen}>{name}</RowButton> : name}
        {isViewer && <span className="text-muted-foreground font-normal"> (you)</span>}
      </span>
      {email && name !== email && (
        <span className="text-muted-foreground text-xs wrap-anywhere">{email}</span>
      )}
      {children}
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
