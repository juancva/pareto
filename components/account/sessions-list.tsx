"use client";

import { useState } from "react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { handleAuthError } from "@/lib/supabase/errors";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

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
      toast.success("All other sessions have been signed out.");
    } catch (err: unknown) {
      setError(handleAuthError(err));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base">Current session</CardTitle>
            <Badge variant="secondary">Active</Badge>
          </div>
          <CardDescription>
            This device — signed in now
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            This is your current session. Signing out other devices will not affect this session.
          </p>
        </CardContent>
      </Card>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <div className="flex justify-end">
        <Button
          variant="outline"
          onClick={handleSignOutOthers}
          disabled={isLoading}
        >
          {isLoading ? "Signing out..." : "Sign out all other devices"}
        </Button>
      </div>
    </div>
  );
}
