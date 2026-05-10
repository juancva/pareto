"use client";

import { useState } from "react";

import { toast } from "@/components/ui/sonner";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Spinner } from "@/components/ui/spinner";
import { generateRecoveryLinkAction } from "@/lib/admin/server-actions";
import { useResetUserPassword, type AdminUser } from "@/lib/hooks/use-admin-users";
import { reportError } from "@/lib/observability";
import { RecoveryLinkView } from "@/components/admin/recovery-link-view";

type Props = {
  user: AdminUser;
  onClose: () => void;
};

function userDisplayName(user: AdminUser): string {
  const name = [user.firstName, user.lastName].filter(Boolean).join(" ").trim();
  return name || user.email;
}

export function ResetPasswordDialog({ user, onClose }: Props) {
  const [view, setView] = useState<"confirm" | "link">("confirm");
  const [link, setLink] = useState<string | null>(null);
  const [isGeneratingLink, setIsGeneratingLink] = useState(false);

  const resetPwd = useResetUserPassword();

  const handleReset = () => {
    resetPwd.mutate(
      { userId: user.id, email: user.email },
      {
        onSuccess: () => {
          toast.success(`Password reset email sent to ${user.email}`);
          onClose();
        },
        onError: (err) => {
          // Rate limit is the most common reason a reset can fail in prod.
          const message = err instanceof Error ? err.message : "";
          if (/rate.?limit|too.?many/i.test(message)) {
            toast.error("Too many reset attempts. Please wait a minute and try again.");
          } else {
            toast.error("Could not send the reset email. Please try again.");
          }
          // reportError is also called inside the hook's onError; no double-log here.
        },
      },
    );
  };

  const handleGetLink = async () => {
    setIsGeneratingLink(true);
    try {
      const res = await generateRecoveryLinkAction({ email: user.email });
      if (res.error || !res.data) {
        if (res.error === "cannot_modify_admin") {
          toast.error("You cannot reset another admin's password.");
          onClose();
        } else {
          toast.error("Could not generate link. Please try again.");
        }
        return;
      }
      setLink(res.data.actionLink);
      setView("link");
    } catch (err) {
      toast.error("Could not generate link. Please try again.");
      void reportError(err);
    } finally {
      setIsGeneratingLink(false);
    }
  };

  const open = true;
  const handleOpenChange = (next: boolean) => {
    if (!next && !resetPwd.isPending && !isGeneratingLink) onClose();
  };

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogContent>
        {view === "confirm" ? (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>Reset password</AlertDialogTitle>
              <AlertDialogDescription>
                Are you sure you would like to reset{" "}
                <span className="text-foreground font-medium">{userDisplayName(user)}</span>
                {"'s password? An email with a reset link will be sent to "}
                <span className="text-foreground font-medium">{user.email}</span>
                {" to create a new password."}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={resetPwd.isPending}>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={handleReset} disabled={resetPwd.isPending}>
                {resetPwd.isPending ? (
                  <>
                    <Spinner className="mr-2" />
                    Sending...
                  </>
                ) : (
                  "Reset"
                )}
              </AlertDialogAction>
            </AlertDialogFooter>
            <div className="text-center text-sm">
              <span className="text-muted-foreground">Not working? </span>
              <Button
                type="button"
                variant="link"
                size="sm"
                className="h-auto p-0 text-sm underline underline-offset-4"
                onClick={handleGetLink}
                disabled={isGeneratingLink || resetPwd.isPending}
              >
                {isGeneratingLink ? "Generating..." : "Get reset password link"}
              </Button>
            </div>
          </>
        ) : (
          <RecoveryLinkView
            title="Reset password link"
            description="Copy this link and share it with the user securely. It expires per Supabase auth settings."
            link={link ?? ""}
          />
        )}
      </AlertDialogContent>
    </AlertDialog>
  );
}
