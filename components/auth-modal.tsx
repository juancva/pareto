"use client";

import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { LoginForm } from "@/components/login-form";
import { SignUpForm } from "@/components/sign-up-form";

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

