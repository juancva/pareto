import { Check } from "lucide-react";
import { PASSWORD_RULES } from "@/lib/auth/validate-password";
import { cn } from "@/lib/utils";

function PasswordRequirementsChecklist({
  password,
  className,
}: {
  password: string;
  className?: string;
}) {
  if (!password) return null;

  return (
    <div
      aria-label="Password requirements"
      aria-live="polite"
      aria-atomic="false"
      className={cn("grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2", className)}
    >
      {PASSWORD_RULES.map((rule) => {
        const met = rule.regex.test(password);
        return (
          <div key={rule.label} className="flex items-center gap-2">
            {met ? (
              <Check
                className="animate-in zoom-in-50 h-3 w-3 shrink-0 text-emerald-600 duration-200"
                strokeWidth={3}
                aria-hidden="true"
              />
            ) : (
              <div className="flex h-3 w-3 shrink-0 items-center justify-center" aria-hidden="true">
                <div className="bg-muted-foreground/30 h-1 w-1 rounded-full" />
              </div>
            )}
            <span
              className={cn(
                "text-xs",
                met
                  ? "font-medium text-emerald-700 dark:text-emerald-500"
                  : "text-muted-foreground",
              )}
            >
              {rule.label}
              <span className="sr-only">{met ? " (met)" : " (not met)"}</span>
            </span>
          </div>
        );
      })}
    </div>
  );
}

export { PasswordRequirementsChecklist };
