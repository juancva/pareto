import type { ComponentProps } from "react";
import { ChevronsUpDownIcon } from "lucide-react";
import { useProfile } from "@repo/hooks";
import { Button } from "@/components/ui/button";
import { screenAt } from "@/lib/dev-toolbar/screens";
import { SIGNED_OUT } from "@/lib/dev-toolbar/test-user-choice";

function NameOfCurrentUser({ email }: { email: string }) {
  const { data: profile } = useProfile();
  return profile?.firstName || email;
}

interface ToolbarButtonProps extends ComponentProps<typeof Button> {
  email: string | null;
  address: string;
}

export function ToolbarButton({ email, address, ...props }: ToolbarButtonProps) {
  const screen = screenAt(address);
  return (
    <Button
      variant="outline"
      className="fixed right-4 bottom-4 z-40 h-10 max-w-[calc(100vw-2rem)] rounded-full shadow-lg"
      {...props}
    >
      <span className="sr-only">Change user or screen:</span>
      <span className="truncate">
        {email === null ? SIGNED_OUT : <NameOfCurrentUser email={email} />}
      </span>
      <span className="text-muted-foreground hidden truncate font-normal sm:inline-block">
        {screen ? `${screen.area} › ${screen.label}` : address.split("?")[0]}
      </span>
      <ChevronsUpDownIcon className="text-muted-foreground" />
    </Button>
  );
}
