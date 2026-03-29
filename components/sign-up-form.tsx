"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { env } from "@/lib/env";
import { createClient } from "@/lib/supabase/client";
import { handleAuthError } from "@/lib/supabase/errors";
import { reportError } from "@/lib/observability";
import { signUpSchema, type SignUpValues } from "@/lib/auth/password-schemas";
import { CONSENT_CONFIG } from "@/lib/auth/consent-config";
import { logAuthEvent, recordConsent } from "@/lib/auth/server-actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { PasswordInput } from "@/components/password-input";
import { PasswordStrengthMeter } from "@/components/password-strength-meter";
import { PasswordRequirementsChecklist } from "@/components/password-requirements-checklist";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Checkbox } from "@/components/ui/checkbox";

export function SignUpForm({ className, ...props }: React.ComponentPropsWithoutRef<"div">) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const form = useForm<SignUpValues>({
    resolver: zodResolver(signUpSchema),
    defaultValues: {
      email: searchParams.get("email") ?? "",
      password: "",
      confirmPassword: "",
    },
    mode: "onChange",
  });

  const [isPasswordFocused, setIsPasswordFocused] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(!CONSENT_CONFIG.enabled);
  const [termsError, setTermsError] = useState(false);
  const pendingConsentRef = useRef(false);
  const consentRecordedRef = useRef(false);

  const email = form.watch("email");

  // Record consent and audit event after session cookie is available.
  // signUp() creates the session client-side, but the cookie hasn't round-tripped
  // to the server yet. onAuthStateChange("SIGNED_IN") fires once the session is
  // established and cookies are set, making Server Actions safe to call.
  const handlePostSignUp = useCallback(() => {
    if (consentRecordedRef.current) return;
    consentRecordedRef.current = true;
    if (CONSENT_CONFIG.enabled) {
      Promise.allSettled([
        recordConsent("terms_of_service", CONSENT_CONFIG.termsVersion),
        recordConsent("privacy_policy", CONSENT_CONFIG.privacyVersion),
      ]).then((results) => {
        const failed = results.filter(
          (r) => r.status === "rejected" || (r.status === "fulfilled" && !r.value.success),
        );
        if (failed.length > 0) {
          reportError(new Error("Failed to record consent during signup"), { failed });
        }
      });
    }
    logAuthEvent("signup").catch(() => {});
  }, []);

  useEffect(() => {
    // Separate client instance is safe: Supabase JS clients share auth state
    // via localStorage, so this listener fires for signUp() on any client.
    const supabase = createClient();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" && pendingConsentRef.current) {
        pendingConsentRef.current = false;
        handlePostSignUp();
      }
    });
    return () => subscription.unsubscribe();
  }, [handlePostSignUp]);

  const onSubmit = async (values: SignUpValues) => {
    if (CONSENT_CONFIG.enabled && !termsAccepted) {
      setTermsError(true);
      return;
    }
    const supabase = createClient();
    try {
      pendingConsentRef.current = true;
      const { error } = await supabase.auth.signUp({
        email: values.email,
        password: values.password,
        options: {
          emailRedirectTo: `${env.NEXT_PUBLIC_SITE_URL ?? window.location.origin}/protected`,
        },
      });
      if (error) {
        pendingConsentRef.current = false;
        throw error;
      }

      // Call directly as fallback: if SIGNED_IN fires before navigation unmounts
      // the component, the listener handles it and pendingConsentRef prevents
      // double execution. If the component unmounts first, this call ensures
      // consent is still recorded.
      handlePostSignUp();
      pendingConsentRef.current = false;
      router.push("/account");
    } catch (err: unknown) {
      form.setError("root", { message: handleAuthError(err) });
    }
  };

  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">Sign up</CardTitle>
          <CardDescription>Create a new account</CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)}>
              <div className="flex flex-col gap-6">
                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Email</FormLabel>
                      <FormControl>
                        <Input
                          type="email"
                          placeholder="m@example.com"
                          autoFocus
                          autoComplete="email"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="password"
                  render={({ field }) => (
                    <FormItem>
                      <div className="flex items-center justify-between">
                        <FormLabel>Password</FormLabel>
                        <PasswordStrengthMeter password={field.value} />
                      </div>
                      <FormControl>
                        <PasswordInput
                          autoComplete="new-password"
                          {...field}
                          onChange={(e) => {
                            field.onChange(e);
                            // Re-validate confirmPassword when password changes (cross-field match)
                            const confirm = form.getValues("confirmPassword");
                            if (confirm) form.trigger("confirmPassword");
                          }}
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
                <FormField
                  control={form.control}
                  name="confirmPassword"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Confirm Password</FormLabel>
                      <FormControl>
                        <PasswordInput autoComplete="new-password" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                {CONSENT_CONFIG.enabled && (
                  <div className="flex flex-col gap-2">
                    <div className="flex items-start gap-2">
                      <Checkbox
                        id="terms"
                        checked={termsAccepted}
                        onCheckedChange={(checked) => {
                          setTermsAccepted(checked === true);
                          if (checked) setTermsError(false);
                        }}
                        aria-required="true"
                        aria-invalid={termsError}
                        aria-describedby={termsError ? "terms-error" : undefined}
                      />
                      <label
                        htmlFor="terms"
                        className="text-muted-foreground text-sm leading-relaxed"
                      >
                        I agree to the{" "}
                        <Link
                          href={CONSENT_CONFIG.termsUrl}
                          className="hover:text-foreground underline underline-offset-4"
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Terms of Service
                        </Link>{" "}
                        and{" "}
                        <Link
                          href={CONSENT_CONFIG.privacyUrl}
                          className="hover:text-foreground underline underline-offset-4"
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Privacy Policy
                        </Link>
                      </label>
                    </div>
                    {termsError && (
                      <p
                        id="terms-error"
                        role="alert"
                        className="text-destructive text-sm font-medium"
                      >
                        You must accept the Terms of Service and Privacy Policy to continue.
                      </p>
                    )}
                  </div>
                )}
                {form.formState.errors.root && (
                  <Alert variant="destructive">
                    <AlertCircle className="h-4 w-4" />
                    <AlertDescription>{form.formState.errors.root.message}</AlertDescription>
                  </Alert>
                )}
                <Button
                  type="submit"
                  className="w-full"
                  disabled={
                    form.formState.isSubmitting ||
                    !form.formState.isValid ||
                    (CONSENT_CONFIG.enabled && !termsAccepted)
                  }
                >
                  {form.formState.isSubmitting ? "Creating an account..." : "Sign up"}
                </Button>
              </div>
              <div className="mt-4 text-center text-sm">
                Already have an account?{" "}
                <Link
                  href={`/login${email ? `?email=${encodeURIComponent(email)}` : ""}`}
                  className="underline underline-offset-4"
                >
                  Login
                </Link>
              </div>
            </form>
          </Form>
        </CardContent>
      </Card>
    </div>
  );
}
