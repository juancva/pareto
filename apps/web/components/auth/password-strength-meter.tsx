import { PASSWORD_RULES, passwordSchema } from "@repo/validators";
import { cn } from "@repo/utils";

function strengthOf(password: string, passed: number) {
  if (passed <= 2) return { label: "Weak", color: "bg-destructive" };
  if (passed < PASSWORD_RULES.length) return { label: "Medium", color: "bg-warning" };
  return passwordSchema.safeParse(password).success
    ? { label: "Strong", color: "bg-success" }
    : { label: "Too long", color: "bg-destructive" };
}

export function PasswordStrengthMeter({
  password,
  className,
}: {
  password: string;
  className?: string;
}) {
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

  const { label, color } = strengthOf(password, passed);

  return (
    <div
      role="progressbar"
      aria-label="Password strength"
      aria-valuenow={passed}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuetext={label}
      className={cn("flex items-center gap-1.5", className)}
    >
      {Array.from({ length: total }, (_, i) => (
        <div
          key={i}
          aria-hidden="true"
          className={cn(
            "h-1.5 flex-1 rounded-full transition-colors duration-300",
            i < passed ? color : "bg-muted",
          )}
        />
      ))}
      <span className="text-foreground text-xs">{label}</span>
    </div>
  );
}
