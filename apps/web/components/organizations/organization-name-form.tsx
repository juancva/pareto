"use client";

import { useState, type SyntheticEvent } from "react";
import { errorText } from "@repo/db/errors";
import { useServerSyncedField, type MyOrganization } from "@repo/hooks";
import { organizationNameSchema } from "@repo/validators";

import { FormAlert } from "@/components/form-alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/sonner";
import { useRenameOrganization } from "@/lib/hooks/use-manage-organization";

export function OrganizationNameForm({ organization }: { organization: MyOrganization }) {
  const name = useServerSyncedField(organization.name, "");
  const rename = useRenameOrganization(organization.id);
  const [refusal, setRefusal] = useState<string>();

  const save = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = organizationNameSchema.safeParse(name.value);
    setRefusal(parsed.error?.issues[0]?.message);
    if (!parsed.success) {
      document.getElementById("organization-name")?.focus();
      return;
    }
    rename.mutate(parsed.data, {
      onSuccess: () => {
        name.setValue(parsed.data);
        name.resetDirty();
        toast.success("Organization renamed");
      },
    });
  };

  return (
    <form onSubmit={save} className="flex max-w-xl flex-col gap-2" noValidate>
      <Label htmlFor="organization-name">Name</Label>
      <div className="flex gap-2">
        <Input
          id="organization-name"
          value={name.value}
          onChange={(event) => name.setValue(event.target.value)}
          disabled={rename.isPending}
          autoComplete="off"
          aria-required="true"
          aria-invalid={Boolean(refusal)}
          aria-describedby="organization-name-error"
          className="min-h-11"
        />
        <Button type="submit" className="min-h-11" disabled={!name.isDirty || rename.isPending}>
          {rename.isPending ? "Saving..." : "Save"}
        </Button>
      </div>
      <p
        id="organization-name-error"
        aria-live="polite"
        className="text-destructive text-sm empty:hidden"
      >
        {refusal}
      </p>
      <FormAlert message={rename.error && errorText(rename.error)} />
    </form>
  );
}
