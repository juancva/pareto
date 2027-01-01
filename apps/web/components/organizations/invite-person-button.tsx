import type { ComponentProps } from "react";
import { UserPlusIcon } from "lucide-react";

import { Button } from "@/components/ui/button";

export function InvitePersonButton(props: ComponentProps<typeof Button>) {
  return (
    <Button variant="outline" {...props}>
      <UserPlusIcon aria-hidden="true" />
      Invite a person
    </Button>
  );
}
