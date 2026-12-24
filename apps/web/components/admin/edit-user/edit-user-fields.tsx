import { useFormContext } from "react-hook-form";
import type { AdminUser } from "@repo/hooks";
import type { AdminEditUserInput } from "@repo/validators";
import { AvatarUploader } from "@/components/admin/avatar-uploader";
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
import type { AvatarChange } from "@/lib/hooks/use-save-user";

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
          {hint && <FormDescription className="text-xs leading-none">{hint}</FormDescription>}
          <FormMessage role="alert" />
        </FormItem>
      )}
    />
  );
}

function RoleField() {
  const { control } = useFormContext<AdminEditUserInput>();
  return (
    <FormField
      control={control}
      name="appRole"
      render={({ field: { value, onChange, onBlur } }) => (
        <FormItem>
          <FormLabel>Role</FormLabel>
          <Select value={value} onValueChange={onChange}>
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
          <FormMessage role="alert" />
        </FormItem>
      )}
    />
  );
}

interface EditUserFieldsProps {
  user: AdminUser;
  isSelf: boolean;
  onAvatarChange: (change: AvatarChange) => void;
}

export function EditUserFields({ user, isSelf, onAvatarChange }: EditUserFieldsProps) {
  const [firstName, lastName] = useFormContext<AdminEditUserInput>().watch([
    "firstName",
    "lastName",
  ]);
  return (
    <>
      <AvatarUploader
        currentAvatarUrl={user.avatarUrl}
        firstName={firstName || (user.firstName ?? "")}
        lastName={lastName || (user.lastName ?? "")}
        email={user.email}
        onFileStaged={(file) => onAvatarChange({ kind: "upload", file })}
        onAvatarRemoved={() => onAvatarChange({ kind: "remove" })}
      />
      <TextField name="firstName" label="First name" />
      <TextField name="lastName" label="Last name" />
      <TextField
        name="email"
        label="Email"
        type="email"
        readOnly={isSelf}
        hint={
          isSelf
            ? "Change your email from your account page."
            : "Sign-in email updates instantly. User isn't notified."
        }
      />
      <RoleField />
    </>
  );
}
