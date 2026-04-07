"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "@/components/ui/sonner";
import { createClient } from "@/lib/supabase/client";
import { handleAuthError } from "@/lib/supabase/errors";
import { logAuthEvent } from "@/lib/auth/server-actions";
import { updatePasswordSchema, type UpdatePasswordValues } from "@/lib/auth/password-schemas";
import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { PasswordFieldGroup } from "@/components/password-field-group";

export function PasswordForm() {
  const form = useForm<UpdatePasswordValues>({
    resolver: zodResolver(updatePasswordSchema),
    defaultValues: { password: "" },
    mode: "onChange",
  });

  const onSubmit = async (values: UpdatePasswordValues) => {
    if (form.formState.isSubmitting) return;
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
        <PasswordFieldGroup control={form.control} name="password" />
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
