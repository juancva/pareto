import { useFormContext } from "react-hook-form";
import type { AdminUser } from "@repo/hooks";
import type { AdminEditUserInput } from "@repo/validators";
import { AvatarUploader } from "@/components/avatar-uploader";
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { useStagedAvatar } from "@/lib/hooks/use-staged-avatar";

function Hint({ children }: { children: string }) {
  return <FormDescription className="text-xs leading-none">{children}</FormDescription>;
}

interface TextFieldProps {
  name: "firstName" | "lastName" | "email";
  label: string;
  type?: "text" | "email";
  hint?: string;
  readOnly?: boolean;
}

function TextField({ name, label, type = "text", hint, readOnly }: TextFieldProps) {
  const { control } = useFormContext<AdminEditUserInput>();
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Input
              type={type}
              autoComplete="off"
              aria-required="true"
              readOnly={readOnly}
              {...field}
            />
          </FormControl>
          {hint && <Hint>{hint}</Hint>}
          <FormMessage role="alert" />
        </FormItem>
      )}
    />
  );
}

function RoleField({ isSelf }: { isSelf: boolean }) {
  const { control } = useFormContext<AdminEditUserInput>();
  return (
    <FormField
      control={control}
      name="appRole"
      render={({ field: { value, onChange, onBlur } }) => (
        <FormItem>
          <FormLabel>Role</FormLabel>
          <Select value={value} onValueChange={onChange} disabled={isSelf}>
            <FormControl>
              <SelectTrigger aria-required="true" className="w-full" onBlur={onBlur}>
                <SelectValue />
              </SelectTrigger>
            </FormControl>
            <SelectContent>
              <SelectItem value="admin">Admin</SelectItem>
              <SelectItem value="standard">Standard</SelectItem>
            </SelectContent>
          </Select>
          {isSelf && <Hint>You cannot change your own role.</Hint>}
          <FormMessage role="alert" />
        </FormItem>
      )}
    />
  );
}

function emailHint(isSelf: boolean, isLocked: boolean): string {
  if (isSelf) return "Change your email from your account page.";
  if (isLocked) return "Only the email of a standard user can change.";
  return "Sign-in email updates instantly. User isn't notified.";
}

interface EditUserFieldsProps {
  user: AdminUser;
  isSelf: boolean;
  avatar: ReturnType<typeof useStagedAvatar>;
}

export function EditUserFields({ user, isSelf, avatar }: EditUserFieldsProps) {
  const { firstName, lastName, email, appRole } = useFormContext<AdminEditUserInput>().watch();
  const isEmailLocked = isSelf || (appRole === "admin" && email === user.email);
  return (
    <>
      <AvatarUploader
        avatar={avatar}
        savedUrl={user.avatarUrl}
        firstName={firstName || (user.firstName ?? "")}
        lastName={lastName || (user.lastName ?? "")}
        email={user.email}
      />
      <TextField name="firstName" label="First name" />
      <TextField name="lastName" label="Last name" />
      <TextField
        name="email"
        label="Email"
        type="email"
        readOnly={isEmailLocked}
        hint={emailHint(isSelf, isEmailLocked)}
      />
      <RoleField isSelf={isSelf} />
    </>
  );
}
