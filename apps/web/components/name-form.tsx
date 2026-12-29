"use client";

import { useState, type SyntheticEvent } from "react";
import { useEditVersion, useServerSyncedField } from "@repo/hooks";
import type { appNameSchema } from "@repo/validators";

import { ConflictDialog } from "@/components/conflict-dialog";
import { FormAlert } from "@/components/form-alert";
import { TextField } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import { useSaveFailure } from "@/lib/hooks/use-save-failure";

interface NameEdit {
  name: string;
  expectedUpdatedAt: string;
}

interface NameFormProps {
  id: string;
  label: string;
  hint?: string;
  placeholder?: string;
  conflictTitle: string;
  schema: typeof appNameSchema;
  saved: { name: string; updatedAt: string };
  change: { isPending: boolean; error: Error | null };
  onSave: (edit: NameEdit, options: { onSuccess: () => void }) => void;
  onSaved: () => void;
}

export function NameForm({
  id,
  conflictTitle,
  schema,
  saved,
  change: { isPending, error },
  onSave,
  onSaved,
  ...field
}: NameFormProps) {
  const name = useServerSyncedField(saved.name);
  const { version } = useEditVersion(saved.updatedAt, name.isDirty);
  const [refusal, setRefusal] = useState<string>();
  const { message, conflict } = useSaveFailure(error);

  const save = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!name.isDirty || isPending) return;
    const parsed = schema.safeParse(name.value);
    setRefusal(parsed.error?.issues[0]?.message);
    if (!parsed.success) {
      document.getElementById(id)?.focus();
      return;
    }
    if (parsed.data === saved.name) {
      name.loadLatest();
      return;
    }
    onSave(
      { name: parsed.data, expectedUpdatedAt: version },
      {
        onSuccess: () => {
          name.loadLatest();
          onSaved();
        },
      },
    );
  };

  return (
    <form onSubmit={save} className="flex flex-col gap-2" noValidate>
      <TextField
        id={id}
        {...field}
        value={name.value}
        onChange={(event) => {
          setRefusal(undefined);
          name.setValue(event.target.value);
        }}
        readOnly={isPending}
        error={refusal}
        className="min-h-11"
        action={
          <Button type="submit" className="min-h-11" disabled={!name.isDirty || isPending}>
            {isPending ? "Saving..." : "Save"}
          </Button>
        }
      />
      <FormAlert message={message} />
      <ConflictDialog title={conflictTitle} {...conflict} onLoadLatest={name.loadLatest} />
    </form>
  );
}
