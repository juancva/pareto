"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { cn, triggerWelcomeEmail } from "@pareto/utils";
import { env } from "@/lib/env";
import { createClient } from "@pareto/db";
import { reportError } from "@/lib/observability";
import { useAuthForm } from "@/lib/auth/use-auth-form";
import { signUpSchema, type SignUpValues } from "@pareto/validators";
import { validateRedirectUrl, DEFAULT_AUTHENTICATED_ROUTE } from "@/lib/auth/redirect";
import { CONSENT_CONFIG } from "@/lib/auth/consent-config";
import { logAuthEvent, recordConsent } from "@/lib/auth/server-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { PasswordInput } from "@/components/auth/password-input";
import { PasswordFieldGroup } from "@/components/auth/password-field-group";
import { AuthFormError } from "@/components/auth/auth-form-error";
import { Checkbox } from "@/components/ui/checkbox";
import { OAuthButtons } from "@/components/auth/oauth-buttons";

export function SignUpForm({ className, ...props }: React.ComponentPropsWithoutRef<"div">) {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Legacy fallback: remove after all callers migrate to "return-url"
  const rawReturn = searchParams.get("return-url") ?? searchParams.get("returnUrl");
  const returnUrl = validateRedirectUrl(rawReturn, DEFAULT_AUTHENTICATED_ROUTE);

  const [termsAccepted, setTermsAccepted] = useState(!CONSENT_CONFIG.enabled);
  const [termsError, setTermsError] = useState(false);
  const pendingConsentRef = useRef(false);
  const consentRecordedRef = useRef(false);
  // S1-S21: bind the listener to the specific user ID from signUp() to prevent
  // consent being recorded for a different user if a concurrent SIGNED_IN event
  // fires (e.g., another tab signs in between signUp() and SIGNED_IN callbacks).
  const pendingUserIdRef = useRef<string | null>(null);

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
          (r) => r.status === "rejected" || (r.status === "fulfilled" && r.value.error !== null),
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
    } = supabase.auth.onAuthStateChange((event, session) => {
      // S1-S21: only fire for the user ID captured at signUp() time; a concurrent
      // SIGNED_IN from another tab must not trigger consent recording for a
      // different user. pendingUserIdRef is set before the signUp() call resolves.
      if (
        event === "SIGNED_IN" &&
        pendingConsentRef.current &&
        session?.user.id === pendingUserIdRef.current
      ) {
        pendingConsentRef.current = false;
        handlePostSignUp();
      }
      if (event === "TOKEN_REFRESHED" && session) {
        // Keeps realtime channels (if any) alive after token refresh.
        // Standard: supabase/realtime-cleanup (slice 8 standard amend).
        supabase.realtime.setAuth(session.access_token);
      }
      // SIGNED_OUT: pendingConsentRef stays; component unmounts via navigation.
      // USER_UPDATED: no action needed in sign-up flow.
    });
    return () => subscription.unsubscribe();
  }, [handlePostSignUp]);

  const { form, isSubmitting, submit } = useAuthForm<SignUpValues>({
    schema: signUpSchema,
    defaultValues: {
      email: searchParams.get("email") ?? "",
      password: "",
      confirmPassword: "",
    },
    onSubmit: async (values, formInstance) => {
      if (CONSENT_CONFIG.enabled && !termsAccepted) {
        setTermsError(true);
        return;
      }
      const supabase = createClient();
      pendingConsentRef.current = true;
      const { data, error } = await supabase.auth.signUp({
        email: values.email,
        password: values.password,
        options: {
          // Route the confirmation link through /callback so it exchanges the
          // PKCE code for a session before landing on the app. Pointing straight
          // at returnUrl leaves the ?code= unexchanged, so the proxy bounces the
          // user to /login and they never get signed in. consent=1 tells /callback
          // to record the accepted terms after confirmation, because with
          // confirmation ON there is no session here to record it client-side.
          // welcome=1 marks this as a signup confirmation so /callback fires the
          // welcome email (an OAuth login also lands on /callback but without it).
          emailRedirectTo: `${env.NEXT_PUBLIC_SITE_URL}/callback?next=${encodeURIComponent(returnUrl)}&welcome=1${
            CONSENT_CONFIG.enabled && termsAccepted ? "&consent=1" : ""
          }`,
        },
      });
      if (error) {
        pendingConsentRef.current = false;
        throw error;
      }

      // S1-S21: capture the new user's ID before the listener can fire so the
      // SIGNED_IN handler can reject events from concurrent sessions.
      pendingUserIdRef.current = data.user?.id ?? null;

      // S1-S24: identities.length === 0 is Supabase's anti-enumeration signal for
      // duplicate emails regardless of email-confirmation setting:
      //   - confirm OFF (default): existing user → identities=[], session returned
      //   - confirm ON (fork): existing user → identities=[], session=null
      //   - confirm ON (fork): new user → identities=[{...}], session=null
      // The post-signup redirect below branches on data.session so this works
      // for both settings without a fork-time edit.
      if (data.user && data.user.identities?.length === 0) {
        pendingConsentRef.current = false;
        pendingUserIdRef.current = null;
        formInstance.setError("root", {
          message: "Unable to create account. Please try a different email or log in.",
        });
        return;
      }

      // Call directly as fallback: if SIGNED_IN fires before navigation unmounts
      // the component, the listener handles it and pendingConsentRef prevents
      // double execution. If the component unmounts first, this call ensures
      // consent is still recorded.
      // Record consent + audit + welcome email only when a session exists
      // (confirmation OFF). recordConsent / logAuthEvent are Server Actions that
      // need a session cookie; with confirmation ON signUp returns no session, so
      // firing them here would fail silently. Consent for confirmed-email signups
      // is recorded at /callback via the consent=1 tag on emailRedirectTo (and the
      // welcome email via the welcome=1 tag), after confirmation establishes a session.
      if (data.session) {
        handlePostSignUp();
        pendingConsentRef.current = false;

        // Fire-and-forget: trigger the welcome email via the Route Handler.
        // A session here means confirmation is OFF, so we have a token to
        // authenticate the call. Confirmation-ON welcome is handled post-confirm.
        void triggerWelcomeEmail(data.session.access_token, window.location.origin).catch(
          (e: unknown) =>
            reportError(e instanceof Error ? e : new Error(String(e)), {
              context: "welcome-email-trigger",
            }),
        );

        router.push(returnUrl);
      } else {
        // Confirmation ON: no session yet, show the "check your email" page.
        router.push("/sign-up-success");
      }
    },
  });

  const email = form.watch("email");

  const loginHref = (() => {
    const params = new URLSearchParams();
    if (email) params.set("email", email);
    if (returnUrl !== DEFAULT_AUTHENTICATED_ROUTE) params.set("return-url", returnUrl);
    const q = params.toString();
    return `/login${q ? `?${q}` : ""}`;
  })();

  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold">Sign up</h1>
        <p className="text-muted-foreground text-sm">Create a new account</p>
      </div>
      <Form {...form}>
        <form onSubmit={submit}>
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
                      autoFocus
                      autoComplete="email"
                      aria-required="true"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <PasswordFieldGroup
              control={form.control}
              name="password"
              label="Password"
              required
              onChange={(e, field) => {
                field.onChange(e);
                const confirm = form.getValues("confirmPassword");
                if (confirm) form.trigger("confirmPassword");
              }}
            />
            <FormField
              control={form.control}
              name="confirmPassword"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Confirm password</FormLabel>
                  <FormControl>
                    <PasswordInput autoComplete="new-password" aria-required="true" {...field} />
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
                  <label htmlFor="terms" className="text-muted-foreground text-sm leading-relaxed">
                    I agree to the{" "}
                    <Link
                      href={CONSENT_CONFIG.termsUrl}
                      className="hover:text-foreground underline underline-offset-4"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Terms of service
                    </Link>{" "}
                    and{" "}
                    <Link
                      href={CONSENT_CONFIG.privacyUrl}
                      className="hover:text-foreground underline underline-offset-4"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Privacy policy
                    </Link>
                  </label>
                </div>
                {termsError && (
                  <p id="terms-error" role="alert" className="text-destructive text-sm font-medium">
                    You must accept the terms of service and privacy policy to continue.
                  </p>
                )}
              </div>
            )}
            <AuthFormError form={form} />
            <Button
              type="submit"
              className="w-full"
              disabled={isSubmitting || (CONSENT_CONFIG.enabled && !termsAccepted)}
            >
              {isSubmitting ? "Creating an account..." : "Sign up"}
            </Button>
          </div>
          <div className="mt-4 text-center text-sm">
            Already have an account?{" "}
            <Link href={loginHref} className="underline underline-offset-4">
              Login
            </Link>
          </div>
          <OAuthButtons returnUrl={returnUrl} className="mt-4" />
        </form>
      </Form>
    </div>
  );
}
