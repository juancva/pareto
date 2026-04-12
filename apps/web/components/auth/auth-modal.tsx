"use client";

import { useState, useEffect, useRef } from "react";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogTitle,
} from "@/components/responsive-dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { LoginForm } from "@/components/auth/login-form";
import { SignUpForm } from "@/components/auth/sign-up-form";

type AuthView = "login" | "sign-up";

// Controlled dialog that renders LoginForm or SignUpForm in a scrollable overlay.
// Navigation after successful auth happens via router.push() inside the forms,
// which naturally closes the dialog by unmounting the page.
//
// Usage:
//   const [open, setOpen] = useState(false);
//   <Button onClick={() => setOpen(true)}>Log in</Button>
//   <AuthModal open={open} onOpenChange={setOpen} />
interface AuthModalProps {
  defaultView?: AuthView;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function AuthModal({ defaultView = "login", open, onOpenChange }: AuthModalProps) {
  const [currentView, setCurrentView] = useState<AuthView>(defaultView);

  // Sync internal view when the modal re-opens with a different defaultView.
  // Required prop->state sync; cannot be derived during render (would override user navigation between login/sign-up tabs).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (open) setCurrentView(defaultView);
  }, [open, defaultView]);

  // Portal cleanup: close overlay on unmount to prevent removeChild crash.
  const openRef = useRef(open);
  useEffect(() => {
    openRef.current = open;
  }, [open]);
  useEffect(() => {
    return () => {
      if (openRef.current) onOpenChange(false);
    };
  }, [onOpenChange]);

  const isLogin = currentView === "login";

  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange}>
      <ResponsiveDialogContent className="p-0 sm:max-w-md" showCloseButton>
        {/* sr-only title satisfies Radix/Vaul a11y requirement; forms render a visible <h1> */}
        <ResponsiveDialogTitle className="sr-only">
          {isLogin ? "Login" : "Sign up"}
        </ResponsiveDialogTitle>
        <ScrollArea className="max-h-[80vh]">
          <div className="p-6">
            {isLogin ? <LoginForm /> : <SignUpForm />}
            <p className="text-muted-foreground mt-4 text-center text-sm">
              {isLogin ? (
                <>
                  Don&apos;t have an account?{" "}
                  <button
                    type="button"
                    className="hover:text-foreground underline underline-offset-4"
                    onClick={() => setCurrentView("sign-up")}
                  >
                    Sign up
                  </button>
                </>
              ) : (
                <>
                  Already have an account?{" "}
                  <button
                    type="button"
                    className="hover:text-foreground underline underline-offset-4"
                    onClick={() => setCurrentView("login")}
                  >
                    Log in
                  </button>
                </>
              )}
            </p>
          </div>
        </ScrollArea>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}
