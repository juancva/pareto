import type { ComponentProps } from "react";
import { ChevronsUpDownIcon, MonitorSmartphoneIcon } from "lucide-react";
import { useProfile } from "@repo/hooks";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { screenAt } from "@/lib/dev-toolbar/screens";
import { SIGNED_OUT } from "@/lib/dev-toolbar/test-user-choice";

function NameOfCurrentUser({ email }: { email: string }) {
  const { data: profile } = useProfile();
  return profile?.firstName || email;
}

interface ToolbarButtonProps extends ComponentProps<typeof Button> {
  email: string | null;
  address: string;
  isChanging: boolean;
}

export function ToolbarButton({ email, address, isChanging, ...props }: ToolbarButtonProps) {
  const screen = screenAt(address);
  return (
    <Button
      variant="outline"
      className="h-10 min-w-0 shrink gap-2 rounded-full pr-3 pl-4 shadow-lg"
      {...props}
    >
      <span className="sr-only">Change user or screen:</span>
      <span className="truncate">
        {email === null ? SIGNED_OUT : <NameOfCurrentUser email={email} />}
      </span>
      <span className="text-muted-foreground hidden truncate font-normal sm:inline-block">
        {screen ? `${screen.area} › ${screen.label}` : address.split("?")[0]}
      </span>
      {isChanging ? (
        <Spinner aria-label="Changing user" className="text-muted-foreground" />
      ) : (
        <ChevronsUpDownIcon className="text-muted-foreground" />
      )}
    </Button>
  );
}

export function DevicesButton(props: ComponentProps<typeof Button>) {
  return (
    <Button
      variant="outline"
      size="icon-lg"
      aria-label="Devices"
      title="Devices"
      className="aria-pressed:bg-muted rounded-full shadow-lg"
      {...props}
    >
      <MonitorSmartphoneIcon />
    </Button>
  );
}
