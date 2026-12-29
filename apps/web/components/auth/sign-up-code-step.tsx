"use client";

import { useState } from "react";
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
import { FormAlert } from "@/components/form-alert";
import { SubmitForm } from "@/components/submit-form";
import { Button } from "@/components/ui/button";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";

const CODE_LENGTH = 6;

const ABOUT_THE_CODE = { wrong_code: "code", code_used_up: "code" } as const;

const SAVED_BY_AN_EARLIER_TRY: ReadonlySet<AppErrorCode> = new Set<AppErrorCode>([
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
  password,
  onFinished,
  onSessionLost,
  ...codeStep
}: SignUpCodeStepProps) {
  const [userWithoutPassword, setUserWithoutPassword] = useState<string | null>(null);

  const savePassword = async (userId: string): Promise<"leaving" | void> => {
    try {
      if (!(await isSignedInAs(userId))) {
        onSessionLost();
        return "leaving";
      }
      const { error } = await createClient().auth.updateUser({ password });
      if (error && !SAVED_BY_AN_EARLIER_TRY.has(toAppError(error).code)) throw error;
      onFinished();
      return "leaving";
    } catch (error) {
      reportFailure("sign-up.password", error);
      setUserWithoutPassword(userId);
    }
  };

  return userWithoutPassword ? (
    <PasswordNotSaved
      email={codeStep.email}
      savePassword={() => savePassword(userWithoutPassword)}
    />
  ) : (
    <EnterCode {...codeStep} savePassword={savePassword} />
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
    <>
      <CodeSentTo email={email} />
      <SubmitForm
        form={form}
        submit={(event) => {
          newCode.forgetProblem();
          void submit(event);
        }}
        className="flex flex-col gap-5"
      >
        <CodeField control={form.control} isDisabled={isCodeUsedUp} />
        <p role="status" className="text-muted-foreground text-sm empty:hidden">
          {newCode.wasSent && !isCodeUsedUp && "We sent a new code. Only the latest one works."}
        </p>
        <FormAlert message={errors.root?.message ?? newCode.problem} />
        <Button
          type="submit"
          className="h-11 w-full"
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
          <TextButton onClick={onChangeEmail} disabled={isSubmitting}>
            Use a different email
          </TextButton>
        </div>
      </SubmitForm>
    </>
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
    <p className="text-muted-foreground flex min-h-11 items-center tabular-nums">
      Send a new code in {secondsLeft}s
    </p>
  ) : (
    <TextButton onClick={onClick} disabled={isSending || isDisabled}>
      {isSending ? "Sending..." : "Send a new code"}
    </TextButton>
  );
}

function CodeSentTo({ email }: { email: string }) {
  return (
    <div className="flex flex-col gap-2">
      <h1 className="text-2xl font-bold">Check your email</h1>
      <p role="status" className="text-muted-foreground text-sm">
        Enter the 6-digit code we sent to{" "}
        <span className="text-foreground font-medium wrap-anywhere">{email}</span>
      </p>
    </div>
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
              className="h-11 text-xl tracking-[0.35em] tabular-nums md:text-xl"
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

function TextButton(props: React.ComponentProps<"button">) {
  return (
    <button
      type="button"
      className="text-foreground focus-visible:ring-ring inline-flex min-h-11 items-center rounded-sm px-2 underline underline-offset-4 focus-visible:ring-2 focus-visible:outline-none disabled:opacity-50"
      {...props}
    />
  );
}

interface PasswordNotSavedProps {
  email: string;
  savePassword: () => Promise<"leaving" | void>;
}

function PasswordNotSaved({ email, savePassword }: PasswordNotSavedProps) {
  const [isSaving, setIsSaving] = useState(false);

  const tryAgain = async () => {
    setIsSaving(true);
    if ((await savePassword()) !== "leaving") setIsSaving(false);
  };

  return (
    <>
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold">One more step</h1>
        <p className="text-muted-foreground text-sm">
          Your email <span className="text-foreground font-medium wrap-anywhere">{email}</span> is
          confirmed.
        </p>
      </div>
      {!isSaving && (
        <FormAlert message="We could not save your password. Check your connection and try again." />
      )}
      <Button
        type="button"
        autoFocus
        className="h-11 w-full"
        disabled={isSaving}
        onClick={tryAgain}
      >
        {isSaving ? "Saving..." : "Try again"}
      </Button>
    </>
  );
}
