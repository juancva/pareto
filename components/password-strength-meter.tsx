import { PASSWORD_RULES } from "@/lib/auth/validate-password";
import { cn } from "@/lib/utils";

// Amber and emerald are used as semantic status colors for the strength indicator,
// consistent with shadcn patterns for warning/success states where design tokens
// (destructive, muted) do not cover the full spectrum needed.

function PasswordStrengthMeter({ password, className }: { password: string; className?: string }) {
  if (!password) return null;

  const passed = PASSWORD_RULES.filter((r) => r.regex.test(password)).length;
  const total = PASSWORD_RULES.length;

  const color = passed <= 2 ? "bg-destructive" : passed === 3 ? "bg-amber-500" : "bg-emerald-600";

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
