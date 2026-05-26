/**
 * Sign-up screen (Pareto mobile).
 *
 * Parity with web: email/password/confirmPassword via supabase.auth.signUp.
 * Email confirmation is disabled in this template, so success routes into (app).
 * If projects re-enable confirmation, branch on `data.session == null`.
 */
import { createClient } from "@pareto/db";
import { signUpSchema, type SignUpInput } from "@pareto/validators";
import { triggerWelcomeEmail } from "@pareto/utils";
import { Link, useRouter } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { FormError } from "@/components/forms/form-error";
import { FormField } from "@/components/forms/form-field";
import { FormInput } from "@/components/forms/form-input";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { handleAuthError, AUTH_ERROR_MESSAGES } from "@pareto/db/errors";
import { reportError, trackEvent } from "@/lib/observability";

type FieldErrors = Partial<Record<keyof SignUpInput, string>>;

export default function SignUpScreen() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  // Prevent setState-after-unmount when the user navigates away while the
  // async sign-up request is still in-flight (e.g. back button during network
  // call). Without this guard React Native logs a "Can't perform a React state
  // update on an unmounted component" warning that may cause subtle bugs.
  const mountedRef = useRef(true);
  useEffect(() => {
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const handleSubmit = async () => {
    setFormError(null);
    const parsed = signUpSchema.safeParse({ email, password, confirmPassword });
    if (!parsed.success) {
      const errors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof SignUpInput | undefined;
        if (key && !errors[key]) errors[key] = issue.message;
      }
      setFieldErrors(errors);
      return;
    }
    setFieldErrors({});
    setIsPending(true);
    try {
      // Construct client lazily inside the handler. Module-scope clients couple
      // import-time execution to side-effects and break Jest mocking of @pareto/db.
      const supabase = createClient();
      const { data, error } = await supabase.auth.signUp({
        email: parsed.data.email,
        password: parsed.data.password,
      });
      if (error) {
        if (!mountedRef.current) return;
        setFormError(handleAuthError(error));
        reportError(error, { scope: "sign-up" });
        return;
      }
      // Detect "email already exists" silent path: Supabase returns success but
      // identities is empty when the address is already registered.
      if (data.user && data.user.identities && data.user.identities.length === 0) {
        // Supabase returns success (no AuthError) when an email is re-registered.
        // Reuse the canonical sanitized copy keyed by user_already_exists so
        // future copy/locale changes flow from a single source of truth.
        if (!mountedRef.current) return;
        setFormError(AUTH_ERROR_MESSAGES.user_already_exists);
        return;
      }
      trackEvent("auth_signup_success");
      // Fire-and-forget: trigger welcome email via the web Route Handler.
      // Gated on session presence: email confirmation disabled (Pareto default) returns
      // a session immediately so the access_token is available. Forks that re-enable
      // email confirmation in Supabase will have session=null here; the email is sent
      // after the user confirms and the session is established (handled server-side).
      // Guard EXPO_PUBLIC_SITE_URL: the template ships it undefined, and a
      // non-null assertion would point the welcome call at "undefined/api/...",
      // breaking the email and logging an error on every fork signup. Skip when
      // unset (forks set it once configured).
      const siteUrl = process.env.EXPO_PUBLIC_SITE_URL;
      if (data.session?.access_token && siteUrl) {
        void triggerWelcomeEmail(data.session.access_token, siteUrl).catch((e: unknown) =>
          reportError(e instanceof Error ? e : new Error(String(e)), {
            context: "welcome-email-trigger",
          }),
        );
      }
      // Email confirmation disabled in Pareto template: session is present immediately.
      // Forks that re-enable confirmation in Supabase will land on /sign-up-success.
      if (data.session) {
        router.replace("/(app)");
      } else {
        router.replace("/(auth)/sign-up-success");
      }
    } catch (err) {
      if (!mountedRef.current) return;
      setFormError("Something went wrong. Please try again.");
      reportError(err, { scope: "sign-up" });
    } finally {
      if (mountedRef.current) setIsPending(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-background">
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        className="flex-1"
      >
        <ScrollView
          contentContainerClassName="grow justify-center px-6 py-8"
          keyboardShouldPersistTaps="handled"
        >
          <View className="flex flex-col gap-6">
            <View className="flex flex-col gap-2">
              <Text className="text-2xl font-bold text-foreground">Create account</Text>
              <Text className="text-muted-foreground">Sign up to get started with Pareto</Text>
            </View>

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
                  returnKeyType="next"
                  editable={!isPending}
                  invalid={!!fieldErrors.email}
                />
                <FormError message={fieldErrors.email} />
              </FormField>

              <FormField label="Password" required>
                <FormInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Create a strong password"
                  secureTextEntry
                  autoComplete="new-password"
                  textContentType="newPassword"
                  returnKeyType="next"
                  editable={!isPending}
                  invalid={!!fieldErrors.password}
                />
                <FormError message={fieldErrors.password} />
              </FormField>

              <FormField label="Confirm password" required>
                <FormInput
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  placeholder="Re-enter your password"
                  secureTextEntry
                  autoComplete="new-password"
                  textContentType="newPassword"
                  returnKeyType="done"
                  onSubmitEditing={handleSubmit}
                  editable={!isPending}
                  invalid={!!fieldErrors.confirmPassword}
                />
                <FormError message={fieldErrors.confirmPassword} />
              </FormField>

              <FormError message={formError} />

              <Button onPress={handleSubmit} disabled={isPending}>
                {isPending ? (
                  <ActivityIndicator className="text-primary-foreground" />
                ) : (
                  <Text className="text-primary-foreground">Create account</Text>
                )}
              </Button>
            </View>

            <Link
              href="/(auth)/login"
              accessibilityRole="link"
              accessibilityLabel="Already have an account? Sign in"
            >
              <Text className="text-sm text-muted-foreground">
                Already have an account?{" "}
                <Text className="text-primary">Sign in</Text>
              </Text>
            </Link>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
