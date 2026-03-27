"use client";

import { useState } from "react";
import { z } from "zod";
import { createClient } from "@/lib/supabase/client";
import { handleAuthError } from "@/lib/supabase/errors";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const emailSchema = z.string().email("Please enter a valid email address");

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

    setIsLoading(true);
    try {
      const supabase = createClient();
      const { error: authError } = await supabase.auth.updateUser({
        email: parsed.data,
      });
      if (authError) throw authError;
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
      <div className="rounded-md border border-border bg-muted/50 p-4 text-sm text-foreground">
        <p>
          Check your email at <strong>{confirmedEmail}</strong> to confirm the
          change. Your current address <strong>{currentEmail}</strong> will
          remain active until you confirm.
        </p>
        <Button
          variant="ghost"
          size="sm"
          className="mt-3 px-0 text-muted-foreground"
          onClick={() => setConfirmedEmail(null)}
        >
          Change a different address
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-6">
      {currentEmail && (
        <p className="text-sm text-muted-foreground">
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
          <p id="email-change-error" role="alert" className="text-sm text-destructive">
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
