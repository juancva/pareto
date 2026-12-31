import type { AdminUser } from "@repo/hooks";
import { RelativeTime } from "@/components/viewer-time";
import { statusLabel } from "@/lib/admin/utils";

const DATES = [
  ["Last active", "lastActiveAt"],
  ["Last login", "lastSignInAt"],
  ["Joined", "createdAt"],
] as const;

export function UserFacts({ user }: { user: AdminUser }) {
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-t pt-4 text-sm">
      <div>
        <dt className="text-muted-foreground text-xs">Status</dt>
        <dd>{statusLabel(user.isActive)}</dd>
      </div>
      {DATES.map(([label, key]) => {
        const iso = user[key];
        return (
          <div key={key}>
            <dt className="text-muted-foreground text-xs">{label}</dt>
            <dd>{iso ? <RelativeTime iso={iso} /> : "Never"}</dd>
          </div>
        );
      })}
    </dl>
  );
}
