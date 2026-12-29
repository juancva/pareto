import { personName } from "@repo/utils";
import { UserAvatar } from "@/components/user-avatar";

interface PersonCellProps {
  person: {
    email: string;
    firstName: string | null;
    lastName: string | null;
    avatarUrl: string | null;
  };
  isViewer?: boolean;
  badgeBelowSm?: React.ReactNode;
}

export function PersonCell({ person, isViewer = false, badgeBelowSm }: PersonCellProps) {
  const { email, firstName, lastName, avatarUrl } = person;
  const name = personName(person);
  return (
    <div className="flex min-w-0 items-center gap-3 whitespace-normal sm:whitespace-nowrap">
      <UserAvatar
        src={avatarUrl}
        firstName={firstName ?? undefined}
        lastName={lastName ?? undefined}
        email={email}
        size="sm"
        className="shrink-0"
      />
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
