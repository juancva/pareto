import { useController, useFormContext } from "react-hook-form";
import type { AdminUser } from "@repo/hooks";
import { isSameEmail, type AdminEditUserInput } from "@repo/validators";
import { AppRoleField } from "@/components/admin/app-role-field";
import { NameFields } from "@/components/admin/name-fields";
import { AvatarUploader } from "@/components/avatar-uploader";
import { TextField } from "@/components/text-field";
import type { useStagedAvatar } from "@/lib/hooks/use-staged-avatar";

function emailHint(isSelf: boolean, isLocked: boolean): string {
  if (isSelf) return "Change your email from your account page.";
  if (isLocked) return "Only the email of a standard user can change.";
  return "Login email updates instantly. User isn't notified.";
}

interface EditUserFieldsProps {
  user: AdminUser;
  isSelf: boolean;
  avatar: ReturnType<typeof useStagedAvatar>;
}

export function EditUserFields({ user, isSelf, avatar }: EditUserFieldsProps) {
  const { control, watch } = useFormContext<AdminEditUserInput>();
  const { firstName, lastName, appRole } = watch();
  const email = useController({ control, name: "email" });
  const isEmailLocked =
    isSelf || (appRole === "admin" && isSameEmail(email.field.value, user.email));
  return (
    <>
      <AvatarUploader
        avatar={avatar}
        savedUrl={user.avatarUrl}
        firstName={firstName || (user.firstName ?? "")}
        lastName={lastName || (user.lastName ?? "")}
        email={user.email}
      />
      <NameFields
        isFirstNameRequired={Boolean(user.firstName)}
        isLastNameRequired={Boolean(user.lastName)}
      />
      <TextField
        id="user-email"
        {...email.field}
        error={email.fieldState.error?.message}
        label="Email"
        type="email"
        readOnly={isEmailLocked}
        hint={emailHint(isSelf, isEmailLocked)}
      />
      <AppRoleField
        disabled={isSelf}
        hint={isSelf ? "You cannot change your own role." : undefined}
      />
    </>
  );
}
