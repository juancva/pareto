import { useController, useFormContext } from "react-hook-form";
import type { AdminUser } from "@repo/hooks";
import { isSameEmail, type AdminEditUserInput } from "@repo/validators";
import { AppRoleField } from "@/components/admin/app-role-field";
import { AvatarUploader } from "@/components/avatar-uploader";
import { TextField } from "@/components/text-field";
import type { useStagedAvatar } from "@/lib/hooks/use-staged-avatar";

interface UserTextFieldProps {
  name: "firstName" | "lastName" | "email";
  label: string;
  type?: "email";
  hint?: string;
  readOnly?: boolean;
  "aria-required"?: boolean;
}

function UserTextField({ name, ...input }: UserTextFieldProps) {
  const { control } = useFormContext<AdminEditUserInput>();
  const { field, fieldState } = useController({ control, name });
  return <TextField id={`user-${name}`} error={fieldState.error?.message} {...input} {...field} />;
}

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
  const { firstName, lastName, email, appRole } = useFormContext<AdminEditUserInput>().watch();
  const isEmailLocked = isSelf || (appRole === "admin" && isSameEmail(email, user.email));
  return (
    <>
      <AvatarUploader
        avatar={avatar}
        savedUrl={user.avatarUrl}
        firstName={firstName || (user.firstName ?? "")}
        lastName={lastName || (user.lastName ?? "")}
        email={user.email}
      />
      <UserTextField name="firstName" label="First name" aria-required={Boolean(user.firstName)} />
      <UserTextField name="lastName" label="Last name" aria-required={Boolean(user.lastName)} />
      <UserTextField
        name="email"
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
