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
import { SavingLabel } from "@/components/admin/edit-user/saving-label";

interface ConfirmEmailDialogProps {
  open: boolean;
  currentEmail: string;
  newEmail: string;
  isSaving: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmEmailDialog({
  open,
  currentEmail,
  newEmail,
  isSaving,
  onConfirm,
  onCancel,
}: ConfirmEmailDialogProps) {
  return (
    <AlertDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !isSaving) onCancel();
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Change email address?</AlertDialogTitle>
          <AlertDialogDescription>
            Change email from <span className="text-foreground font-medium">{currentEmail}</span> to{" "}
            <span className="text-foreground font-medium">{newEmail}</span>? This takes effect
            immediately, signs the user out and removes their password and linked Google, GitHub or
            Apple access. They set a new password with &quot;Forgot your password?&quot; and the new
            email. The user is not notified.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isSaving}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={(event) => {
              event.preventDefault();
              onConfirm();
            }}
            disabled={isSaving}
            aria-busy={isSaving}
          >
            {isSaving ? <SavingLabel /> : "Change email"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
