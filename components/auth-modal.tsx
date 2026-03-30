"use client";

import { useState, useEffect } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { LoginForm } from "@/components/login-form";
import { SignUpForm } from "@/components/sign-up-form";

type AuthView = "login" | "sign-up";

// Controlled dialog that renders LoginForm or SignUpForm in a scrollable overlay.
// Navigation after successful auth happens via router.push() inside the forms,
// which naturally closes the dialog by unmounting the page.
interface AuthModalProps {
  defaultView?: AuthView;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function AuthModal({
  defaultView = "login",
  open,
  onOpenChange,
}: AuthModalProps) {
  const [currentView, setCurrentView] = useState<AuthView>(defaultView);

  // Sync internal view when the modal re-opens with a different defaultView.
  useEffect(() => {
    if (open) setCurrentView(defaultView);
  }, [open, defaultView]);

  // Close portal on unmount to prevent Radix removeChild crash.
  useEffect(() => {
    return () => {
      onOpenChange(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isLogin = currentView === "login";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="p-0 sm:max-w-md" showCloseButton>
        {/* sr-only title satisfies Radix a11y requirement; forms render a visible <h1> */}
        <DialogTitle className="sr-only">
          {isLogin ? "Login" : "Sign up"}
        </DialogTitle>
        <ScrollArea className="max-h-[80vh]">
          <div className="p-6">
            {isLogin ? <LoginForm /> : <SignUpForm />}
            <p className="mt-4 text-center text-sm text-muted-foreground">
              {isLogin ? (
                <>
                  Don&apos;t have an account?{" "}
                  <button
                    type="button"
                    className="underline underline-offset-4 hover:text-foreground"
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
                    className="underline underline-offset-4 hover:text-foreground"
                    onClick={() => setCurrentView("login")}
                  >
                    Log in
                  </button>
                </>
              )}
            </p>
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}

// Compound trigger: wraps DialogTrigger + Button for one-line usage at call sites.
interface AuthModalTriggerProps {
  label?: string;
  defaultView?: AuthView;
  className?: string;
  variant?: React.ComponentProps<typeof Button>["variant"];
}

export function AuthModalTrigger({
  label,
  defaultView = "login",
  className,
  variant = "default",
}: AuthModalTriggerProps) {
  const defaultLabel = defaultView === "login" ? "Log in" : "Sign up";

  return (
    <DialogTrigger asChild>
      <Button variant={variant} className={cn(className)}>
        {label ?? defaultLabel}
      </Button>
    </DialogTrigger>
  );
}
