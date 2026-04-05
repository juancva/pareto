"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { reportError } from "@/lib/observability";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const CONFIRMATION_WORD = "DEACTIVATE";

// FORK DECISION REQUIRED: See docs/features/account-deactivation.md
// This only sets is_active=false for the current user. Each fork must decide:
//   1. RLS: are deactivated users visible to org members? (add is_active filter to profiles_select)
//   2. Cascade: content, memberships, notifications on deactivation
//   3. GDPR delete: separate flow from deactivate (profiles.deleted_at exists but RPC not implemented)

export function DangerZone() {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Portal cleanup: close overlay on unmount to prevent removeChild crash.
  useEffect(() => {
    return () => setIsOpen(false);
  }, []);

  const isConfirmed = confirmText === CONFIRMATION_WORD;

  const handleDeactivate = async () => {
    if (!isConfirmed || isLoading) return;
    setError(null);
    setIsLoading(true);

    try {
      const supabase = createClient();
      const { error: rpcError } = await supabase.rpc("deactivate_my_account");
      if (rpcError) {
        reportError(rpcError);
        setError("Something went wrong. Please try again or contact support.");
        return;
      }
      await supabase.auth.signOut();
      router.push("/login?reason=deactivated");
    } finally {
      setIsLoading(false);
    }
  };

  const handleOpenChange = (open: boolean) => {
    setIsOpen(open);
    if (!open) {
      setConfirmText("");
      setError(null);
    }
  };

  return (
    <div className="flex justify-end">
      <Dialog open={isOpen} onOpenChange={handleOpenChange}>
        <DialogTrigger asChild>
          <Button variant="destructive">Deactivate account</Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Deactivate account</DialogTitle>
            <DialogDescription>
              Your account will be blocked from signing in. Your data is kept safe and can be
              restored by contacting support. To confirm, type <strong>{CONFIRMATION_WORD}</strong>{" "}
              below.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-2 py-2">
            <Label htmlFor="confirm-deactivate">Type {CONFIRMATION_WORD} to confirm</Label>
            <Input
              id="confirm-deactivate"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder={CONFIRMATION_WORD}
              autoComplete="off"
              autoFocus
              aria-invalid={!!error}
              aria-describedby={error ? "deactivate-error" : undefined}
            />
          </div>

          {error && (
            <p id="deactivate-error" role="alert" className="text-destructive text-sm">
              {error}
            </p>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => handleOpenChange(false)} disabled={isLoading}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDeactivate}
              disabled={!isConfirmed || isLoading}
            >
              {isLoading ? "Deactivating..." : "Deactivate account"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
