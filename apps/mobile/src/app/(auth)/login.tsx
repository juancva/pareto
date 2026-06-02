/**
 * Login screen (Pareto mobile).
 *
 * Parity with web: email/password flow via supabase.auth.signInWithPassword.
 * Uses @pareto/validators loginSchema for client-side validation.
 * Never uses @supabase/ssr or next/headers (mobile-auth-pattern rule).
 */
import { createClient } from "@pareto/db";
import { loginSchema, type LoginInput } from "@pareto/validators";
import { Link } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { FormError } from "@/components/forms/form-error";
import { FormField } from "@/components/forms/form-field";
import { FormInput } from "@/components/forms/form-input";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { handleAuthError } from "@pareto/db/errors";
import { signInWithOAuth, type OAuthProvider } from "@/lib/auth/oauth";
import { reportError, trackEvent } from "@/lib/observability";

type FieldErrors = Partial<Record<keyof LoginInput, string>>;

export default function LoginScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);
  const [oauthPending, setOauthPending] = useState<OAuthProvider | null>(null);
  // S1-S25: guard against state updates after the component unmounts during long-running
  // operations (especially the OAuth browser session which the user can abandon)
  const mountedRef = useRef(true);
  useEffect(() => () => { mountedRef.current = false; }, []);

  const handleOAuth = async (provider: OAuthProvider) => {
    setFormError(null);
    setOauthPending(provider);
    const result = await signInWithOAuth(provider);
    if (!mountedRef.current) return;
    setOauthPending(null);
    // S1-S15: AuthGate in _layout.tsx handles navigation after SIGNED_IN fires;
    // calling router.replace here is a duplicate that races with AuthGate.
    if (result.ok === false && !result.cancelled) {
      // OAuth errors come pre-sanitized from signInWithOAuth (OAuthResult.error
      // is already a user-friendly string). The password path below uses
      // handleAuthError because signInWithPassword returns AuthError objects.
      setFormError(result.error);
    }
  };

  const handleSubmit = async () => {
    setFormError(null);
    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      const errors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof LoginInput | undefined;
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
      const { error } = await supabase.auth.signInWithPassword(parsed.data);
      if (!mountedRef.current) return; // S1-S25: component may unmount during async sign-in
      if (error) {
        setFormError(handleAuthError(error));
        reportError(error, { scope: "login" });
        return;
      }
      trackEvent("auth_login_success");
      // S1-S15: AuthGate in _layout.tsx handles navigation after SIGNED_IN fires;
      // calling router.replace here is a duplicate that races with AuthGate.
    } catch (err) {
      if (!mountedRef.current) return; // S1-S25
      setFormError("Something went wrong. Please try again.");
      reportError(err, { scope: "login" });
    } finally {
      if (mountedRef.current) setIsPending(false); // S1-S25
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
              <Text className="text-2xl font-bold text-foreground">Welcome back</Text>
              <Text className="text-muted-foreground">Sign in to your Pareto account</Text>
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
                  editable={!isPending}
                  invalid={!!fieldErrors.email}
                  returnKeyType="next"
                />
                <FormError message={fieldErrors.email} />
              </FormField>

              <FormField label="Password" required>
                <FormInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Your password"
                  secureTextEntry
                  autoComplete="password"
                  textContentType="password"
                  editable={!isPending}
                  invalid={!!fieldErrors.password}
                  returnKeyType="done"
                  onSubmitEditing={handleSubmit}
                />
                <FormError message={fieldErrors.password} />
              </FormField>

              <FormError message={formError} />

              <Button onPress={handleSubmit} disabled={isPending || !!oauthPending}>
                {isPending ? (
                  <ActivityIndicator className="text-primary-foreground" />
                ) : (
                  <Text className="text-primary-foreground">Sign in</Text>
                )}
              </Button>
            </View>

            <View className="flex flex-col gap-3">
              <View className="flex flex-row items-center gap-3">
                <View className="h-px flex-1 bg-border" />
                <Text className="text-xs text-muted-foreground">OR</Text>
                <View className="h-px flex-1 bg-border" />
              </View>

              <Button
                variant="outline"
                onPress={() => handleOAuth("apple")}
                disabled={isPending || !!oauthPending}
              >
                {oauthPending === "apple" ? (
                  <ActivityIndicator className="text-primary-foreground" />
                ) : (
                  <Text>Continue with Apple</Text>
                )}
              </Button>

              <Button
                variant="outline"
                onPress={() => handleOAuth("github")}
                disabled={isPending || !!oauthPending}
              >
                {oauthPending === "github" ? (
                  <ActivityIndicator className="text-primary-foreground" />
                ) : (
                  <Text>Continue with GitHub</Text>
                )}
              </Button>
            </View>

            <View className="flex flex-col gap-2">
              <Link href="/(auth)/forgot-password" accessibilityRole="link">
                <Text className="text-sm text-primary">Forgot your password?</Text>
              </Link>
              <Link
                href="/(auth)/sign-up"
                accessibilityRole="link"
                accessibilityLabel="Don't have an account? Sign up"
              >
                <Text className="text-sm text-muted-foreground">
                  Don&apos;t have an account?{" "}
                  <Text className="text-primary">Sign up</Text>
                </Text>
              </Link>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
