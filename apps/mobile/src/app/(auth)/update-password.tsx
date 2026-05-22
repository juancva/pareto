/**
 * Update password screen (Pareto mobile).
 *
 * Caught via deep link pareto://update-password after the user taps the
 * reset email. Supabase fires a PASSWORD_RECOVERY auth event when the
 * recovery token is exchanged. We MUST wait for that event before allowing
 * the password to change: otherwise, if user A taps a reset link on a phone
 * where user B is signed in, the form would silently overwrite B's password.
 */
import { createClient } from "@pareto/db";
import { updatePasswordSchema, type UpdatePasswordInput } from "@pareto/validators";
import { useRouter } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { FormError } from "@/components/forms/form-error";
import { FormField } from "@/components/forms/form-field";
import { FormInput } from "@/components/forms/form-input";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { handleAuthError } from "@pareto/db/errors";
import { reportError, trackEvent } from "@/lib/observability";

type FieldErrors = Partial<Record<keyof UpdatePasswordInput, string>>;

export default function UpdatePasswordScreen() {
  const router = useRouter();
  // S1-S11: lazy construction; SecureStore adapter is ready when component mounts
  const supabase = useRef(createClient()).current;
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);
  const [isRecoverySession, setIsRecoverySession] = useState(false);
  const hasRecoveryRef = useRef(false);
  const fallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let cancelled = false;

    // SECURITY: we rely EXCLUSIVELY on the PASSWORD_RECOVERY auth event.
    // A prior implementation fell back to getSession() when the event was
    // missed, but ANY active session at mount time would then be marked as
    // a recovery session, enabling account takeover on shared devices:
    // if user B is signed in and user A taps their reset link, getSession()
    // returns B's session, and A's new password overwrites B's credentials.
    // If the event is missed (rare), the user must request a new link —
    // security outweighs this edge case.
    const { data: subscription } = supabase.auth.onAuthStateChange((event) => {
      if (cancelled) return;
      if (event === "PASSWORD_RECOVERY") {
        hasRecoveryRef.current = true;
        // Cancel the fallback timer as soon as the recovery event arrives.
        // Otherwise the timer could fire AFTER the user opened the form (valid
        // recovery session) but BEFORE they tap "Update password", surfacing
        // a stale "link no longer valid" error on a form the user can still use.
        if (fallbackTimerRef.current) {
          clearTimeout(fallbackTimerRef.current);
          fallbackTimerRef.current = null;
        }
        setIsRecoverySession(true);
        setFormError(null);
      }
    });

    // Fallback: if the event does not appear within 15 s (allowing for slow
    // networks and cold deep-link resolution), the link is expired or was
    // already used. Use a ref instead of reading state in an updater to
    // avoid side-effect-in-setter hazards under StrictMode.
    fallbackTimerRef.current = setTimeout(() => {
      if (!hasRecoveryRef.current && !cancelled) {
        setFormError(
          "This recovery link is no longer valid. Please request a new password reset."
        );
      }
    }, 15000);

    return () => {
      cancelled = true;
      subscription.subscription.unsubscribe();
      if (fallbackTimerRef.current) {
        clearTimeout(fallbackTimerRef.current);
        fallbackTimerRef.current = null;
      }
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
        setFormError(handleAuthError(error));
        reportError(error, { scope: "update-password" });
        return;
      }
      // S8: invalidate other active sessions after password change (security best
      // practice). Failure is non-blocking (the local session is already valid)
      // but we still report so we notice if the API starts rejecting the call.
      try {
        await supabase.auth.signOut({ scope: "others" });
      } catch (signOutErr) {
        reportError(signOutErr, { scope: "update-password-signout-others" });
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
                  accessibilityValue={{ text: "In progress" }}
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
                  placeholder="8+ chars, upper, lower, number"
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

              <Button onPress={handleSubmit} disabled={isPending || !isRecoverySession} accessibilityLabel="Update password">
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
