import Link from "next/link";
import { Button } from "@/components/ui/button";

export function LoggedOutLinks({ as: Anchor = Link }: { as?: typeof Link | "a" }) {
  return (
    <div className="flex items-center gap-2">
      <Button asChild size="sm" variant="outline">
        <Anchor href="/login">Log in</Anchor>
      </Button>
      <Button asChild size="sm">
        <Anchor href="/sign-up">Sign up</Anchor>
      </Button>
    </div>
  );
}
