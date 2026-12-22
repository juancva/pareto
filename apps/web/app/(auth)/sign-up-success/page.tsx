import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ResendConfirmationForm } from "@/components/auth/resend-confirmation-form";
import { AuthSplitLayout } from "@/components/auth/auth-split-layout";
import { LegalPagesRefresh } from "@/components/realtime/legal-pages-refresh";
import { getShownVersions } from "@/lib/legal/published-documents";

export const metadata: Metadata = { title: "Check your email" };

export default async function Page() {
  const asksForTerms = (await getShownVersions()) !== null;

  return (
    <AuthSplitLayout>
      <LegalPagesRefresh />
      <div className="flex flex-col gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-2xl">
              <h1>Check your email</h1>
            </CardTitle>
            <CardDescription>Confirm your address to finish signing up</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <p className="text-muted-foreground text-sm">
              We sent a confirmation link to your email. Click it to activate your account, then
              sign in. The link can take a minute to arrive; check your spam folder if you do not
              see it.
            </p>
            <Button asChild className="w-full">
              <Link href="/login">Continue to login</Link>
            </Button>
            <div className="border-border flex flex-col gap-4 border-t pt-4">
              <p className="text-muted-foreground text-sm">
                Did the link expire or never arrive? Ask for a new one.
              </p>
              <Suspense>
                <ResendConfirmationForm asksForTerms={asksForTerms} />
              </Suspense>
            </div>
          </CardContent>
        </Card>
      </div>
    </AuthSplitLayout>
  );
}
