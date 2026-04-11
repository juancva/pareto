/**
 * Update password screen (Blueprint mobile).
 *
 * Caught via deep link blueprint://update-password after the user taps the
 * reset email. Supabase fires a PASSWORD_RECOVERY auth event when the
 * recovery token is exchanged. We MUST wait for that event before allowing
 * the password to change: otherwise, if user A taps a reset link on a phone
 * where user B is signed in, the form would silently overwrite B's password.
 */
import { createClient } from "@blueprint/db";
import { updatePasswordSchema, type UpdatePasswordInput } from "@blueprint/validators";
import { useRouter } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { FormError } from "@/components/forms/form-error";
import { FormField } from "@/components/forms/form-field";
import { FormInput } from "@/components/forms/form-input";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { friendlyAuthError } from "@/lib/auth/error-messages";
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
  const [isRecoverySession, setIsRecoverySession] = useState(false);
  const hasRecoveryRef = useRef(false);

  useEffect(() => {
    let cancelled = false;

    const markRecovery = () => {
      if (cancelled) return;
      hasRecoveryRef.current = true;
      setIsRecoverySession(true);
      // Clear any stale "link invalid" error surfaced by the fallback timer
      // racing a late-resolving getSession().
      setFormError(null);
    };

    // Only allow password change after Supabase confirms a PASSWORD_RECOVERY
    // event for this session. Without this guard, an unrelated signed-in
    // user could have their password overwritten.
    const { data: subscription } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") markRecovery();
    });

    // Race fix: if Supabase already processed the deep link before this screen
    // mounted, the PASSWORD_RECOVERY event is gone. Any active session at mount
    // time IS the recovery session (the user arrived via the reset email).
    supabase.auth
      .getSession()
      .then(({ data: { session } }) => {
        if (session) markRecovery();
      })
      .catch((err) => {
        reportError(err, { scope: "update-password.getSession" });
      });

    // Fallback: if neither the event nor a session appears within 5 s, the
    // link is expired or was already used. Use a ref instead of reading state
    // in an updater to avoid side-effect-in-setter hazards under StrictMode.
    const fallbackTimer = setTimeout(() => {
      if (!hasRecoveryRef.current && !cancelled) {
        setFormError(
          "This recovery link is no longer valid. Please request a new password reset."
        );
      }
    }, 5000);

    return () => {
      cancelled = true;
      subscription.subscription.unsubscribe();
      clearTimeout(fallbackTimer);
    };
  }, []);

  const handleSubmit = async () => {
    if (!isRecoverySession) {
      setFormError("This link is no longer valid. Please request a new password reset.");
      return;
    }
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
        setFormError(friendlyAuthError(error.message));
        reportError(error, { scope: "update-password" });
        return;
      }
      // S8: invalidate other active sessions after password change (security best
      // practice). Failure is non-blocking — the local session is already valid.
      try {
        await supabase.auth.signOut({ scope: "others" });
      } catch {
        // non-blocking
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
              {isRecoverySession ? (
                <Text className="text-muted-foreground">
                  Choose a strong password you haven&apos;t used before.
                </Text>
              ) : (
                <View
                  className="flex-row items-center gap-2"
                  accessibilityRole="progressbar"
                  accessibilityLabel="Waiting for recovery link to be confirmed"
                >
                  <ActivityIndicator />
                  <Text className="text-muted-foreground">
                    Waiting for the recovery link to be confirmed...
                  </Text>
                </View>
              )}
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
                  editable={!isPending && isRecoverySession}
                  invalid={!!fieldErrors.password}
                  returnKeyType="next"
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
                  editable={!isPending && isRecoverySession}
                  invalid={!!fieldErrors.confirmPassword}
                  returnKeyType="done"
                  onSubmitEditing={handleSubmit}
                />
                <FormError message={fieldErrors.confirmPassword} />
              </FormField>

              <FormError message={formError} />

              <Button onPress={handleSubmit} disabled={isPending || !isRecoverySession}>
                {isPending ? (
                  <ActivityIndicator className="text-primary-foreground" />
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
