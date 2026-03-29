"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { handleAuthError } from "@/lib/supabase/errors";
import { logAuthEvent } from "@/lib/auth/server-actions";
import { emailSchema } from "@/lib/auth/password-schemas";
import { Mail } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface EmailChangeFormProps {
  currentEmail?: string;
}

export function EmailChangeForm({ currentEmail }: EmailChangeFormProps) {
  const [newEmail, setNewEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [confirmedEmail, setConfirmedEmail] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;
    setError(null);

    const parsed = emailSchema.safeParse(newEmail);
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }

    if (parsed.data.toLowerCase() === currentEmail?.toLowerCase()) {
      setError("New email must be different from your current address");
      return;
    }

    setIsLoading(true);
    try {
      const supabase = createClient();
      const { error: authError } = await supabase.auth.updateUser({
        email: parsed.data,
      });
      if (authError) throw authError;
      logAuthEvent("email_change_requested").catch(() => {});
      setConfirmedEmail(parsed.data);
      setNewEmail("");
    } catch (err: unknown) {
      setError(handleAuthError(err));
    } finally {
      setIsLoading(false);
    }
  };

  if (confirmedEmail) {
    return (
      <Alert>
        <Mail className="size-4" />
        <AlertDescription>
          Check your email at <strong>{confirmedEmail}</strong> to confirm the change. Your current
          address <strong>{currentEmail}</strong> will remain active until you confirm.
        </AlertDescription>
        <Button
          variant="link"
          size="sm"
          className="mt-3 h-auto p-0"
          onClick={() => setConfirmedEmail(null)}
        >
          Change a different address
        </Button>
      </Alert>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      {currentEmail && (
        <p className="text-muted-foreground text-sm">
          Current address: <span className="text-foreground">{currentEmail}</span>
        </p>
      )}

      <div className="grid gap-2">
        <Label htmlFor="new-email">New email address</Label>
        <Input
          id="new-email"
          type="email"
          value={newEmail}
          onChange={(e) => setNewEmail(e.target.value)}
          placeholder="you@example.com"
          autoComplete="email"
          aria-invalid={!!error}
          aria-describedby={error ? "email-change-error" : undefined}
          required
        />
        {error && (
          <p id="email-change-error" role="alert" className="text-destructive text-sm">
            {error}
          </p>
        )}
      </div>

      <div className="flex justify-end">
        <Button type="submit" disabled={isLoading}>
          {isLoading ? "Sending..." : "Send confirmation"}
        </Button>
      </div>
    </form>
  );
}
