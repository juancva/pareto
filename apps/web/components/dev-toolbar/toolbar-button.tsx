import type { ComponentProps } from "react";
import { ChevronsUpDownIcon, MonitorSmartphoneIcon } from "lucide-react";
import { useProfile } from "@repo/hooks";
import { cn } from "@repo/utils";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { nameOf, screenAt } from "@/lib/dev-toolbar/screens";
import { SIGNED_OUT } from "@/lib/dev-toolbar/test-user-choice";

function NameOfCurrentUser({ email }: { email: string }) {
  const { data: profile } = useProfile();
  return profile?.firstName || email;
}

const PILL = "h-10 gap-2 rounded-full pr-3 pl-4 shadow-lg";

interface UserButtonProps extends ComponentProps<typeof Button> {
  email: string | null;
  isChanging: boolean;
}

export function UserButton({ email, isChanging, className, ...props }: UserButtonProps) {
  return (
    <Button variant="outline" className={cn(PILL, "max-w-1/2", className)} {...props}>
      <span className="sr-only">User:</span>
      <span className="truncate">
        {email === null ? SIGNED_OUT : <NameOfCurrentUser email={email} />}
      </span>
      {isChanging ? (
        <Spinner aria-label="Changing user" className="text-muted-foreground" />
      ) : (
        <ChevronsUpDownIcon className="text-muted-foreground" />
      )}
    </Button>
  );
}

interface ScreenButtonProps extends ComponentProps<typeof Button> {
  address: string;
}

export function ScreenButton({ address, className, ...props }: ScreenButtonProps) {
  const screen = screenAt(address);
  const name = screen ? nameOf(screen) : address.split("?")[0];
  return (
    <Button
      variant="outline"
      title={name}
      className={cn(
        PILL,
        "text-muted-foreground aria-expanded:text-foreground min-w-0 shrink font-normal",
        className,
      )}
      {...props}
    >
      <span className="sr-only">Screen:</span>
      <span className="truncate">
        {screen && <span className="max-sm:hidden">{screen.area} › </span>}
        {screen?.label ?? name}
      </span>
      <ChevronsUpDownIcon />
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
      className="aria-pressed:bg-muted rounded-full shadow-lg max-sm:hidden"
      {...props}
    >
      <MonitorSmartphoneIcon />
    </Button>
  );
}
