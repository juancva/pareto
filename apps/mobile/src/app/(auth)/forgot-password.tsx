/**
 * Forgot password screen (Pareto mobile).
 *
 * Sends reset email via supabase.auth.resetPasswordForEmail with deep link
 * back to pareto://update-password (configured via app.json expo.scheme).
 */
import { createClient } from "@pareto/db";
import { forgotPasswordSchema, type ForgotPasswordInput } from "@pareto/validators";
import * as Linking from "expo-linking";
import { Link } from "expo-router";
import React, { useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { FormError } from "@/components/forms/form-error";
import { FormField } from "@/components/forms/form-field";
import { FormInput } from "@/components/forms/form-input";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { handleAuthError } from "@pareto/db/errors";
import { reportError, trackEvent } from "@/lib/observability";

type FieldErrors = Partial<Record<keyof ForgotPasswordInput, string>>;

export default function ForgotPasswordScreen() {
  const [email, setEmail] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async () => {
    setFormError(null);
    const parsed = forgotPasswordSchema.safeParse({ email });
    if (!parsed.success) {
      const errors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof ForgotPasswordInput | undefined;
        if (key && !errors[key]) errors[key] = issue.message;
      }
      setFieldErrors(errors);
      return;
    }
    setFieldErrors({});
    setIsPending(true);
    try {
      // S1-S11: lazy construction; SecureStore adapter is ready when user submits
      const supabase = createClient();
      const redirectTo = Linking.createURL("/update-password");
      const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
        redirectTo,
      });
      if (error) {
        setFormError(handleAuthError(error));
        reportError(error, { scope: "forgot-password" });
        return;
      }
      trackEvent("auth_forgot_password_sent");
      setSent(true);
    } catch (err) {
      setFormError("Something went wrong. Please try again.");
      reportError(err, { scope: "forgot-password" });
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
              <Text className="text-2xl font-bold text-foreground">Reset password</Text>
              <Text className="text-muted-foreground">
                Enter your email and we&apos;ll send you a reset link.
              </Text>
            </View>

            {sent ? (
              <View className="flex flex-col gap-4">
                <Text className="text-foreground">
                  Check your inbox for a reset link. You can close this screen.
                </Text>
                <Link href="/(auth)/login" accessibilityRole="link">
                  <Text className="text-sm text-primary">Back to sign in</Text>
                </Link>
              </View>
            ) : (
              <View className="flex flex-col gap-4">
                <FormField label="Email" required>
                  <FormInput
                    value={email}
                    onChangeText={setEmail}
                    placeholder="you@example.com"
                    autoCapitalize="none"
                    autoComplete="email"
                    keyboardType="email-address"
                    textContentType="emailAddress"
                    returnKeyType="done"
                    onSubmitEditing={handleSubmit}
                    editable={!isPending}
                    invalid={!!fieldErrors.email}
                  />
                  <FormError message={fieldErrors.email} />
                </FormField>

                <FormError message={formError} />

                <Button onPress={handleSubmit} disabled={isPending}>
                  {isPending ? (
                    <ActivityIndicator className="text-primary-foreground" />
                  ) : (
                    <Text className="text-primary-foreground">Send reset link</Text>
                  )}
                </Button>

                <Link href="/(auth)/login" accessibilityRole="link">
                  <Text className="text-sm text-muted-foreground">Back to sign in</Text>
                </Link>
              </View>
            )}
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
