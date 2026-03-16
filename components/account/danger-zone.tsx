"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { toAppError } from "@/lib/supabase/errors";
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
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isConfirmed = confirmText === CONFIRMATION_WORD;

  const handleDeactivate = async () => {
    if (!isConfirmed || isLoading) return;
    setError(null);
    setIsLoading(true);

    try {
      const supabase = createClient();
      // TODO: Replace with supabase.rpc('deactivate_my_account') once that RPC
      // exists (task 1C-2). The current update_my_profile RPC does not expose
      // is_active — the profiles trigger blocks it for non-service-role callers.
      const { error: rpcError } = await supabase.rpc("deactivate_my_account" as never);
      if (rpcError) throw toAppError(rpcError);

      await supabase.auth.signOut();
      toast.success("Your account has been deactivated.");
      router.push("/auth/login?reason=deactivated");
    } catch (err: unknown) {
      // 'code' in err distinguishes AppError (user-friendly) from raw SDK/network errors
      const message = err instanceof Error && "code" in err
        ? err.message
        : "Something went wrong. Please try again.";
      setError(message);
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
      <p className="text-sm text-muted-foreground">
        Deactivating your account will prevent you from signing in. Your data
        will be retained and can be restored by contacting support.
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
                This action will prevent you from signing in. Your data will be
                retained. To confirm, type{" "}
                <strong>{CONFIRMATION_WORD}</strong> below.
              </DialogDescription>
            </DialogHeader>

            <div className="grid gap-2 py-2">
              <Label htmlFor="confirm-deactivate">
                Type {CONFIRMATION_WORD} to confirm
              </Label>
              <Input
                id="confirm-deactivate"
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                placeholder={CONFIRMATION_WORD}
                autoComplete="off"
              />
            </div>

            {error && (
              <p role="alert" className="text-sm text-destructive">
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
