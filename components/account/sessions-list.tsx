"use client";

import { useState } from "react";
import { toast } from "@/components/ui/sonner";
import { createClient } from "@/lib/supabase/client";
import { handleAuthError } from "@/lib/supabase/errors";
import { logAuthEvent } from "@/lib/auth/server-actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export function SessionsList() {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignOutOthers = async () => {
    if (isLoading) return;
    setError(null);
    setIsLoading(true);
    try {
      const supabase = createClient();
      const { error: authError } = await supabase.auth.signOut({
        scope: "others",
      });
      if (authError) throw authError;
      logAuthEvent("sessions_revoked").catch(() => {});
      toast.success("All other sessions have been signed out.");
    } catch (err: unknown) {
      setError(handleAuthError(err));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="text-base">Current session</CardTitle>
          <Badge variant="secondary">Active</Badge>
        </div>
        <CardDescription>
          This device — signed in now. Signing out other devices will not affect this session.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {error && (
          <p role="alert" className="text-destructive text-sm">
            {error}
          </p>
        )}

        <div className="flex justify-end">
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="outline" disabled={isLoading}>
                {isLoading ? "Signing out..." : "Sign out all other devices"}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Sign out other devices?</AlertDialogTitle>
                <AlertDialogDescription>
                  This will immediately end all other active sessions. Your current session will not
                  be affected.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={handleSignOutOthers} disabled={isLoading}>
                  {isLoading ? "Signing out..." : "Sign out"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </CardContent>
    </Card>
  );
}
