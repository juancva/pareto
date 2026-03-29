import { PASSWORD_RULES } from "@/lib/auth/validate-password";
import { cn } from "@/lib/utils";

function PasswordStrengthMeter({ password, className }: { password: string; className?: string }) {
  if (!password) {
    return (
      <div className={cn("invisible flex items-center gap-1.5", className)} aria-hidden="true">
        {Array.from({ length: PASSWORD_RULES.length }, (_, i) => (
          <div key={i} className="bg-muted h-1.5 flex-1 rounded-full" />
        ))}
        <span className="text-xs">&nbsp;</span>
      </div>
    );
  }

  const passed = PASSWORD_RULES.filter((r) => r.regex.test(password)).length;
  const total = PASSWORD_RULES.length;

  const color = passed <= 2 ? "bg-destructive" : passed === 3 ? "bg-warning" : "bg-success";

  const label = passed <= 2 ? "Weak" : passed === 3 ? "Medium" : "Strong";

  return (
    <div
      role="group"
      aria-label="Password strength"
      className={cn("flex items-center gap-1.5", className)}
    >
      {Array.from({ length: total }, (_, i) => (
        <div
          key={i}
          className={cn(
            "h-1.5 flex-1 rounded-full transition-colors duration-300",
            i < passed ? color : "bg-muted",
          )}
        />
      ))}
      <span className="text-muted-foreground text-xs" aria-live="polite" aria-atomic="true">
        {label}
      </span>
    </div>
  );
}

export { PasswordStrengthMeter };
