import { personName } from "@repo/utils";
import { UserAvatar, type PersonWithAvatar } from "@/components/user-avatar";

interface PersonCellProps {
  person: PersonWithAvatar;
  isViewer?: boolean;
  badgeBelowSm?: React.ReactNode;
}

export function PersonCell({ person, isViewer = false, badgeBelowSm }: PersonCellProps) {
  const { email } = person;
  const name = personName(person);
  return (
    <div className="flex min-w-0 items-center gap-3 max-sm:whitespace-normal">
      <UserAvatar person={person} size="sm" />
      <div className="flex min-w-0 flex-col">
        <span className="text-sm font-medium wrap-anywhere">
          {name}
          {isViewer && <span className="text-muted-foreground font-normal"> (you)</span>}
        </span>
        {name !== email && (
          <span className="text-muted-foreground text-xs wrap-anywhere">{email}</span>
        )}
        {badgeBelowSm && <div className="pt-1 sm:hidden">{badgeBelowSm}</div>}
      </div>
    </div>
  );
}
