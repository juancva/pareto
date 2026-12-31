import { Button } from "@/components/ui/button";

const LOCAL_TOOLS = [
  { label: "Emails", href: process.env.DEV_TOOLBAR_EMAILS_URL },
  { label: "Database", href: process.env.DEV_TOOLBAR_DATABASE_URL },
];

export function ToolbarFooter() {
  if (process.env.DEV_TOOLBAR_PLACE !== "local") return null;
  return (
    <div className="flex items-center justify-end gap-1 border-t px-4 py-2">
      {LOCAL_TOOLS.map(({ label, href }) => (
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
