"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { Control } from "react-hook-form";
import { createClient } from "@repo/db";
import { toAppError, type AppErrorCode } from "@repo/db/errors";
import { isSignedInAs } from "@/lib/auth/is-signed-in-as";
import { signUpCodeSchema, type SignUpCodeValues } from "@repo/validators";
import { reportFailure } from "@/lib/errors/report-failure";
import { redeemSignUpCode } from "@/lib/auth/redeem-sign-up-code";
import { useResend } from "@/lib/auth/use-resend";
import { useSubmitForm } from "@/lib/forms/use-submit-form";
import { AuthStep } from "@/components/auth/auth-step";
import { NewPasswordForm, type FailedPassword } from "@/components/auth/new-password-form";
import { FormAlert } from "@/components/form-alert";
import { SubmitForm } from "@/components/submit-form";
import { Button } from "@/components/ui/button";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";

const CODE_LENGTH = 6;

const ABOUT_THE_CODE = { wrong_code: "code", code_used_up: "code" } as const;

const PASSWORD_SOURCE = "sign-up.password";

const ACCOUNT_HAS_A_PASSWORD: ReadonlySet<AppErrorCode> = new Set<AppErrorCode>([
  "wrong_current_password",
  "same_password",
]);

interface SignUpCodeStepProps {
  email: string;
  password: string;
  onEmailProved: () => void;
  onFinished: () => void;
  onSessionLost: () => void;
  onChangeEmail: () => void;
}

export function SignUpCodeStep({
  password: firstPassword,
  onFinished,
  onSessionLost,
  ...codeStep
}: SignUpCodeStepProps) {
  const [unsaved, setUnsaved] = useState<(FailedPassword & { userId: string }) | null>(null);
  const passwordsThatMayBeSaved = useRef(new Set<string>());

  const savePassword = async (userId: string, password: string): Promise<"leaving"> => {
    const leaveBy = (exit: () => void) => {
      exit();
      return "leaving" as const;
    };
    if (!(await isSignedInAs(userId))) return leaveBy(onSessionLost);

    const maybeSaved = passwordsThatMayBeSaved.current;
    const isTheOnlyOneSent = maybeSaved.size === 1 && maybeSaved.has(password);
    maybeSaved.add(password);
    const { error } = await createClient().auth.updateUser({ password });
    if (!error) return leaveBy(onFinished);

    const { code } = toAppError(error);
    if (ACCOUNT_HAS_A_PASSWORD.has(code)) {
      return leaveBy(isTheOnlyOneSent ? onFinished : onSessionLost);
    }
    if (code === "weak_password") maybeSaved.delete(password);
    throw error;
  };

  const saveFirstPassword = async (userId: string): Promise<"leaving" | void> => {
    try {
      return await savePassword(userId, firstPassword);
    } catch (error) {
      const failure = reportFailure(PASSWORD_SOURCE, error);
      setUnsaved({ userId, password: firstPassword, failure });
    }
  };

  if (!unsaved) return <EnterCode {...codeStep} savePassword={saveFirstPassword} />;
  return (
    <AuthStep
      title="One more step"
      description={
        <>
          Your email <span className="text-foreground font-medium">{codeStep.email}</span> is
          confirmed.
        </>
      }
    >
      <NewPasswordForm
        source={PASSWORD_SOURCE}
        label="Password"
        failed={unsaved}
        onSave={(password) => savePassword(unsaved.userId, password)}
      />
    </AuthStep>
  );
}

interface EnterCodeProps {
  email: string;
  onEmailProved: () => void;
  onChangeEmail: () => void;
  savePassword: (userId: string) => Promise<"leaving" | void>;
}

function EnterCode({ email, onEmailProved, onChangeEmail, savePassword }: EnterCodeProps) {
  const { form, isSubmitting, submit } = useSubmitForm<SignUpCodeValues>({
    source: "sign-up.code",
    schema: signUpCodeSchema,
    defaultValues: { code: "" },
    fieldOf: ABOUT_THE_CODE,
    onSubmit: async ({ code }) => {
      const userId = await redeemSignUpCode(email, code);
      onEmailProved();
      return savePassword(userId);
    },
  });

  const newCode = useResend({
    source: "sign-up.resend",
    send: async (captchaToken) => {
      const { error } = await createClient().auth.resend({
        type: "signup",
        email,
        options: { captchaToken },
      });
      if (error) throw error;
    },
    onSent: () => {
      flushSync(() => form.reset());
      form.setFocus("code");
    },
  });
  const isIncomplete = form.watch("code").length < CODE_LENGTH;
  const { errors } = form.formState;
  const isCodeUsedUp = errors.code?.type === "code_used_up";

  return (
    <AuthStep
      title="Check your email"
      announcesDescription
      description={
        <>
          Enter the 6-digit code we sent to{" "}
          <span className="text-foreground font-medium">{email}</span>
        </>
      }
    >
      <SubmitForm
        form={form}
        submit={(event) => {
          newCode.forgetProblem();
          void submit(event);
        }}
        className="flex flex-col gap-6"
      >
        <CodeField control={form.control} isDisabled={isCodeUsedUp} />
        <p role="status" className="text-muted-foreground text-sm empty:hidden">
          {newCode.wasSent && !isCodeUsedUp && "We sent a new code. Only the latest one works."}
        </p>
        <FormAlert message={errors.root?.message ?? newCode.problem} />
        <Button
          type="submit"
          className="w-full"
          disabled={isIncomplete || isSubmitting || newCode.isSending || isCodeUsedUp}
        >
          {isSubmitting ? "Confirming..." : "Confirm email"}
        </Button>
        {newCode.humanCheck}
        <div className="flex flex-col items-center text-sm">
          <SendAgain
            secondsLeft={newCode.secondsLeft}
            isSending={newCode.isSending}
            isDisabled={isSubmitting}
            onClick={() => {
              form.clearErrors("root");
              void newCode.resend();
            }}
          />
          <Button type="button" variant="link" onClick={onChangeEmail} disabled={isSubmitting}>
            Use a different email
          </Button>
        </div>
      </SubmitForm>
    </AuthStep>
  );
}

interface SendAgainProps {
  secondsLeft: number;
  isSending: boolean;
  isDisabled: boolean;
  onClick: () => void;
}

function SendAgain({ secondsLeft, isSending, isDisabled, onClick }: SendAgainProps) {
  return secondsLeft > 0 ? (
    <p className="text-muted-foreground flex min-h-9 items-center tabular-nums pointer-coarse:min-h-11">
      Send a new code in {secondsLeft}s
    </p>
  ) : (
    <Button type="button" variant="link" onClick={onClick} disabled={isSending || isDisabled}>
      {isSending ? "Sending..." : "Send a new code"}
    </Button>
  );
}

interface CodeFieldProps {
  control: Control<SignUpCodeValues>;
  isDisabled: boolean;
}

function CodeField({ control, isDisabled }: CodeFieldProps) {
  return (
    <FormField
      control={control}
      name="code"
      render={({ field }) => (
        <FormItem>
          <FormLabel>Code</FormLabel>
          <FormControl>
            <Input
              inputMode="numeric"
              autoComplete="one-time-code"
              autoFocus
              aria-required="true"
              className="text-xl tracking-[0.35em] tabular-nums md:text-xl"
              {...field}
              disabled={isDisabled}
              onChange={({ target }) =>
                field.onChange(target.value.replace(/\D/g, "").slice(0, CODE_LENGTH))
              }
            />
          </FormControl>
          <FormMessage role="alert" />
        </FormItem>
      )}
    />
  );
}
