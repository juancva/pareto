"use client";

import { useState, type SyntheticEvent } from "react";
import { useEditVersion, useServerSyncedField, type MyOrganization } from "@repo/hooks";
import { organizationNameSchema } from "@repo/validators";

import { ConflictDialog } from "@/components/conflict-dialog";
import { FormAlert } from "@/components/form-alert";
import { TextField } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import { useRenameOrganization } from "@/lib/hooks/use-manage-organization";
import { useSaveFailure } from "@/lib/hooks/use-save-failure";

const FIELD_ID = "organization-name";

export function OrganizationNameForm({ organization }: { organization: MyOrganization }) {
  const { mutate, isPending, error } = useRenameOrganization(organization.id);
  const name = useServerSyncedField(organization.name);
  const { version } = useEditVersion(organization.updatedAt, name.isDirty);
  const [refusal, setRefusal] = useState<string>();
  const { message, conflict } = useSaveFailure(error);

  const save = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!name.isDirty || isPending) return;
    const parsed = organizationNameSchema.safeParse(name.value);
    setRefusal(parsed.error?.issues[0]?.message);
    if (!parsed.success) {
      document.getElementById(FIELD_ID)?.focus();
      return;
    }
    if (parsed.data === organization.name) {
      name.loadLatest();
      return;
    }
    mutate(
      { name: parsed.data, expectedUpdatedAt: version },
      {
        onSuccess: () => {
          name.loadLatest();
          toast.success("Organization renamed");
        },
      },
    );
  };

  return (
    <form onSubmit={save} className="flex max-w-xl flex-col gap-2" noValidate>
      <TextField
        id={FIELD_ID}
        label="Name"
        value={name.value}
        onChange={(event) => {
          setRefusal(undefined);
          name.setValue(event.target.value);
        }}
        readOnly={isPending}
        error={refusal}
        action={
          <Button type="submit" disabled={!name.isDirty || isPending}>
            {isPending ? "Saving..." : "Save"}
          </Button>
        }
      />
      <FormAlert message={message} />
      <ConflictDialog
        title="Someone else renamed the organization"
        {...conflict}
        onLoadLatest={name.loadLatest}
      />
    </form>
  );
}
