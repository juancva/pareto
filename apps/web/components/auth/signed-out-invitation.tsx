import { AuthStep } from "@/components/auth/auth-step";
import { Button } from "@/components/ui/button";
import { authPageHref } from "@/lib/auth/auth-page-href";
import { invitationPath } from "@/lib/routes";

export function SignedOutInvitation({ code }: { code: string }) {
  const returnUrl = invitationPath(code);

  return (
    <AuthStep
      title="You were invited"
      description="Create an account or log in with the address that received the email. Then you can accept or decline."
    >
      <div className="flex flex-col gap-2">
        <Button asChild>
          <a href={authPageHref("/sign-up", returnUrl)}>Create account</a>
        </Button>
        <Button asChild variant="outline">
          <a href={authPageHref("/login", returnUrl)}>Log in</a>
        </Button>
      </div>
    </AuthStep>
  );
}
