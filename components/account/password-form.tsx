"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";
import { handleAuthError } from "@/lib/supabase/errors";
import { logAuthEvent } from "@/lib/auth/server-actions";
import { updatePasswordSchema, type UpdatePasswordValues } from "@/lib/auth/password-schemas";
import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { PasswordInput } from "@/components/password-input";
import { PasswordStrengthMeter } from "@/components/password-strength-meter";
import { PasswordRequirementsChecklist } from "@/components/password-requirements-checklist";

export function PasswordForm() {
  const [isPasswordFocused, setIsPasswordFocused] = useState(false);

  const form = useForm<UpdatePasswordValues>({
    resolver: zodResolver(updatePasswordSchema),
    defaultValues: { password: "" },
    mode: "onChange",
  });

  const onSubmit = async (values: UpdatePasswordValues) => {
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({
        password: values.password,
      });
      if (error) throw error;
      logAuthEvent("password_changed").catch(() => {});
      toast.success("Password updated.");
      form.reset();
    } catch (err: unknown) {
      form.setError("root", { message: handleAuthError(err) });
    }
  };

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-6">
        <FormField
          control={form.control}
          name="password"
          render={({ field }) => (
            <FormItem>
              <div className="flex items-center justify-between">
                <FormLabel>New password</FormLabel>
                <PasswordStrengthMeter password={field.value} />
              </div>
              <FormControl>
                <PasswordInput
                  autoComplete="new-password"
                  {...field}
                  onFocus={() => setIsPasswordFocused(true)}
                  onBlur={() => {
                    field.onBlur();
                    setIsPasswordFocused(false);
                  }}
                />
              </FormControl>
              <PasswordRequirementsChecklist
                password={field.value}
                className={cn(!(isPasswordFocused || field.value) && "sr-only")}
              />
              <FormMessage />
            </FormItem>
          )}
        />
        {form.formState.errors.root && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{form.formState.errors.root.message}</AlertDescription>
          </Alert>
        )}
        <div className="flex justify-end">
          <Button type="submit" disabled={form.formState.isSubmitting || !form.formState.isValid}>
            {form.formState.isSubmitting ? "Updating..." : "Update password"}
          </Button>
        </div>
      </form>
    </Form>
  );
}
