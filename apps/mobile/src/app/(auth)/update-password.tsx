/**
 * Update password screen (Blueprint mobile).
 *
 * Caught via deep link blueprint://update-password after the user taps the
 * reset email. By the time this screen renders, Supabase has already
 * exchanged the recovery token for a session (handled by detectSessionInUrl
 * in the native client + expo-linking in app/_layout.tsx).
 */
import { createClient } from "@blueprint/db";
import { updatePasswordSchema, type UpdatePasswordInput } from "@blueprint/validators";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { FormError } from "@/components/forms/form-error";
import { FormField } from "@/components/forms/form-field";
import { FormInput } from "@/components/forms/form-input";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { reportError, trackEvent } from "@/lib/observability";

const supabase = createClient();

type FieldErrors = Partial<Record<keyof UpdatePasswordInput, string>>;

export default function UpdatePasswordScreen() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  const handleSubmit = async () => {
    setFormError(null);
    const parsed = updatePasswordSchema.safeParse({ password, confirmPassword });
    if (!parsed.success) {
      const errors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof UpdatePasswordInput | undefined;
        if (key && !errors[key]) errors[key] = issue.message;
      }
      setFieldErrors(errors);
      return;
    }
    setFieldErrors({});
    setIsPending(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
      if (error) {
        setFormError(error.message);
        reportError(error, { scope: "update-password" });
        return;
      }
      trackEvent("auth_password_updated");
      router.replace("/(app)");
    } catch (err) {
      setFormError("Something went wrong. Please try again.");
      reportError(err, { scope: "update-password" });
    } finally {
      setIsPending(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-background">
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        className="flex-1"
      >
        <View className="flex-1 justify-center px-6">
          <View className="flex flex-col gap-6">
            <View className="flex flex-col gap-2">
              <Text className="text-2xl font-bold text-foreground">Set new password</Text>
              <Text className="text-muted-foreground">
                Choose a strong password you haven&apos;t used before.
              </Text>
            </View>

            <View className="flex flex-col gap-4">
              <FormField label="New password">
                <FormInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder="At least 8 characters"
                  secureTextEntry
                  autoComplete="new-password"
                  textContentType="newPassword"
                  editable={!isPending}
                  invalid={!!fieldErrors.password}
                />
                <FormError message={fieldErrors.password} />
              </FormField>

              <FormField label="Confirm new password">
                <FormInput
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  placeholder="Re-enter your password"
                  secureTextEntry
                  autoComplete="new-password"
                  textContentType="newPassword"
                  editable={!isPending}
                  invalid={!!fieldErrors.confirmPassword}
                />
                <FormError message={fieldErrors.confirmPassword} />
              </FormField>

              <FormError message={formError} />

              <Button onPress={handleSubmit} disabled={isPending}>
                {isPending ? (
                  <ActivityIndicator />
                ) : (
                  <Text className="text-primary-foreground">Update password</Text>
                )}
              </Button>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
