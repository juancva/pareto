"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useEditVersion, useProfile, useUpdateProfile, type Profile } from "@repo/hooks";
import { fullNameSchema, type FullName } from "@repo/validators";

import { AuthFormError } from "@/components/auth/auth-form-error";
import { AuthStep } from "@/components/auth/auth-step";
import { NameFields } from "@/components/name-fields";
import { SubmitForm } from "@/components/submit-form";
import { Button } from "@/components/ui/button";
import { useSubmitForm } from "@/lib/forms/use-submit-form";

export function WelcomeForm({ destination }: { destination: string }) {
  const router = useRouter();
  const { data: profile } = useProfile();
  const isNamed = Boolean(profile?.firstName && profile.lastName);

  useEffect(() => {
    if (isNamed) router.replace(destination);
  }, [isNamed, destination, router]);

  return profile ? <NameForm profile={profile} isLeaving={isNamed} /> : null;
}

function NameForm({ profile, isLeaving }: { profile: Profile; isLeaving: boolean }) {
  const { mutateAsync } = useUpdateProfile();
  const { form, submit, canSubmit, isSubmitting } = useSubmitForm<FullName>({
    source: "welcome.name",
    schema: fullNameSchema,
    defaultValues: { firstName: profile.firstName ?? "", lastName: profile.lastName ?? "" },
    onSubmit: async (names) => {
      await mutateAsync({ ...names, expectedUpdatedAt: version });
    },
  });
  const { version } = useEditVersion(profile.updatedAt, form.formState.isDirty);
  const isBusy = isSubmitting || isLeaving;

  return (
    <AuthStep title="Tell us who you are" description="You can change this later.">
      <SubmitForm form={form} submit={submit} className="flex flex-col gap-6">
        <NameFields isFirstNameRequired isLastNameRequired isOwnName readOnly={isBusy} />
        <AuthFormError form={form} />
        <Button type="submit" className="w-full" disabled={!canSubmit || isLeaving}>
          {isBusy ? "Saving..." : "Continue"}
        </Button>
      </SubmitForm>
    </AuthStep>
  );
}
