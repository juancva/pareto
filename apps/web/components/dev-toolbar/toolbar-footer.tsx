import { MonitorSmartphoneIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

const LOCAL_TOOLS = [
  { label: "Emails", href: process.env.DEV_TOOLBAR_EMAILS_URL },
  { label: "Database", href: process.env.DEV_TOOLBAR_DATABASE_URL },
];

interface ToolbarFooterProps {
  isChanging: boolean;
  onDevices: () => void;
}

export function ToolbarFooter({ isChanging, onDevices }: ToolbarFooterProps) {
  return (
    <div className="flex items-center gap-1 border-t px-4 py-2">
      <Button
        size="sm"
        variant="outline"
        className="mr-auto"
        disabled={isChanging}
        onClick={onDevices}
      >
        <MonitorSmartphoneIcon />
        Devices
      </Button>
      {isChanging && <Spinner aria-label="Changing user" className="text-muted-foreground" />}
      {process.env.DEV_TOOLBAR_PLACE === "local" &&
        LOCAL_TOOLS.map(({ label, href }) => (
          <Button
            key={label}
            asChild
            size="sm"
            variant="ghost"
            className="text-muted-foreground text-xs font-normal"
          >
            <a href={href} target="_blank" rel="noreferrer">
              {label}
            </a>
          </Button>
        ))}
    </div>
  );
}
