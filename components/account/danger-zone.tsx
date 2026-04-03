"use client";

import { useState, useEffect } from "react";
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

const CONFIRMATION_WORD = "DELETE";

export function DangerZone() {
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
      // TODO: Implement supabase.rpc('deactivate_my_account') (task 1C-2).
      // The profiles trigger blocks is_active changes for non-service-role callers.
      setError("Account deactivation is not yet available.");
      return;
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
    <div className="flex flex-col gap-4">
      <p className="text-muted-foreground text-sm">
        Deactivating your account will prevent you from signing in. Your data will be retained and
        can be restored by contacting support.
      </p>

      <div className="flex justify-end">
        <Dialog open={isOpen} onOpenChange={handleOpenChange}>
          <DialogTrigger asChild>
            <Button variant="destructive">Deactivate account</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Deactivate account</DialogTitle>
              <DialogDescription>
                This action will prevent you from signing in. Your data will be retained. To
                confirm, type <strong>{CONFIRMATION_WORD}</strong> below.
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
              <Button
                variant="outline"
                onClick={() => handleOpenChange(false)}
                disabled={isLoading}
              >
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
    </div>
  );
}
