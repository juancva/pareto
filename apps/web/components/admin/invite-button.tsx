import type { ComponentProps } from "react";
import { UserPlus } from "lucide-react";

import { Button } from "@/components/ui/button";

export function InviteButton(props: ComponentProps<typeof Button>) {
  return (
    <Button {...props}>
      <UserPlus />
      Invite a user
    </Button>
  );
}
