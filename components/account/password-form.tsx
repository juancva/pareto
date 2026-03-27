"use client";

import { useState } from "react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { handleAuthError } from "@/lib/supabase/errors";
import { validatePassword } from "@/lib/auth/validate-password";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function PasswordForm() {
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const strengthRules = [
    { label: "At least 8 characters", met: newPassword.length >= 8 },
    { label: "Uppercase letter", met: /[A-Z]/.test(newPassword) },
    { label: "Lowercase letter", met: /[a-z]/.test(newPassword) },
    { label: "Number", met: /[0-9]/.test(newPassword) },
  ];
  const strengthScore = strengthRules.filter((r) => r.met).length;
  const strengthLabel =
    strengthScore === 0
      ? null
      : strengthScore <= 1
        ? "Weak"
        : strengthScore <= 2
          ? "Fair"
          : strengthScore <= 3
            ? "Good"
            : "Strong";
  const strengthColor =
    strengthScore <= 1
      ? "bg-destructive"
      : strengthScore <= 2
        ? "bg-muted-foreground"
        : strengthScore <= 3
          ? "bg-primary/70"
          : "bg-primary";

  const strengthLabelColor =
    strengthScore <= 1
      ? "text-destructive"
      : strengthScore <= 3
        ? "text-muted-foreground"
        : "text-primary";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;
    setError(null);

    if (newPassword !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    const passwordError = validatePassword(newPassword);
    if (passwordError) {
      setError(passwordError);
      return;
    }

    setIsLoading(true);
    try {
      const supabase = createClient();
      const { error: authError } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (authError) throw authError;
      toast.success("Password updated.");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err: unknown) {
      setError(handleAuthError(err));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      <div className="grid gap-2">
        <Label htmlFor="new-password">New password</Label>
        <Input
          id="new-password"
          type="password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          autoComplete="new-password"
          aria-invalid={!!error}
          aria-describedby={[
            newPassword.length > 0 ? "password-strength" : null,
            error ? "password-error" : null,
          ].filter(Boolean).join(" ") || undefined}
          required
        />
        {newPassword.length > 0 && (
          <div className="space-y-1">
            <div className="flex gap-1" aria-hidden="true">
              {strengthRules.map((_, i) => (
                <div
                  key={i}
                  className={`h-1 flex-1 rounded-full transition-colors ${
                    i < strengthScore ? strengthColor : "bg-muted"
                  }`}
                />
              ))}
            </div>
            {strengthLabel && (
              <p id="password-strength" className={`text-xs ${strengthLabelColor}`}>
                Password strength: {strengthLabel}
              </p>
            )}
            <ul className="space-y-0.5">
              {strengthRules.map((rule) => (
                <li
                  key={rule.label}
                  aria-label={`${rule.label}: ${rule.met ? "met" : "not met"}`}
                  className={`text-xs flex items-center gap-1 ${rule.met ? "text-primary" : "text-muted-foreground"}`}
                >
                  <span aria-hidden="true">{rule.met ? "✓" : "○"}</span>
                  {rule.label}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="grid gap-2">
        <Label htmlFor="confirm-password">Confirm new password</Label>
        <Input
          id="confirm-password"
          type="password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          autoComplete="new-password"
          aria-invalid={!!error}
          aria-describedby={error ? "password-error" : undefined}
          required
        />
      </div>

      {error && (
        <p id="password-error" role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <div className="flex justify-end">
        <Button type="submit" disabled={isLoading}>
          {isLoading ? "Updating..." : "Update password"}
        </Button>
      </div>
    </form>
  );
}
