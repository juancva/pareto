import { Button } from "@/components/ui/button";
import type { useResend } from "@/lib/auth/use-resend";

interface SendAgainProps {
  what: "code" | "link";
  resend: Pick<ReturnType<typeof useResend>, "secondsLeft" | "isSending">;
  isDisabled?: boolean;
  onClick: () => void;
}

export function SendAgain({ what, resend, isDisabled, onClick }: SendAgainProps) {
  const { secondsLeft, isSending } = resend;
  return secondsLeft > 0 ? (
    <p className="text-muted-foreground flex min-h-9 items-center text-sm tabular-nums pointer-coarse:min-h-11">
      Send a new {what} in {secondsLeft}s
    </p>
  ) : (
    <Button type="button" variant="link" onClick={onClick} disabled={isSending || isDisabled}>
      {isSending ? "Sending..." : `Send a new ${what}`}
    </Button>
  );
}
