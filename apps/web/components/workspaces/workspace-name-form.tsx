"use client";

import { useState, type SyntheticEvent } from "react";
import { useEditVersion, useProfile, useServerSyncedField, type MyWorkspace } from "@repo/hooks";
import { workspaceNameSchema } from "@repo/validators";

import { ConflictDialog } from "@/components/conflict-dialog";
import { FormAlert } from "@/components/form-alert";
import { TextField } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import { useRenameWorkspace } from "@/lib/hooks/use-manage-workspace";
import { useSaveFailure } from "@/lib/hooks/use-save-failure";

const FIELD_ID = "workspace-name";

export function WorkspaceNameForm({ workspace }: { workspace: MyWorkspace }) {
  const { mutate, isPending, error } = useRenameWorkspace(workspace.id);
  const name = useServerSyncedField(workspace.name);
  const { version } = useEditVersion(workspace.updatedAt, name.isDirty);
  const { data: viewer } = useProfile();
  const suggestsOwnName = workspace.workspaceRole === "owner" && viewer?.firstName;
  const [refusal, setRefusal] = useState<string>();
  const { message, conflict } = useSaveFailure(error);

  const save = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!name.isDirty || isPending) return;
    const parsed = workspaceNameSchema.safeParse(name.value);
    setRefusal(parsed.error?.issues[0]?.message);
    if (!parsed.success) {
      document.getElementById(FIELD_ID)?.focus();
      return;
    }
    if (parsed.data === workspace.name) {
      name.loadLatest();
      return;
    }
    mutate(
      { name: parsed.data, expectedUpdatedAt: version },
      {
        onSuccess: () => {
          name.loadLatest();
          toast.success("Workspace renamed");
        },
      },
    );
  };

  return (
    <form onSubmit={save} className="flex max-w-xl flex-col gap-2" noValidate>
      <TextField
        id={FIELD_ID}
        label="Name"
        placeholder={suggestsOwnName ? `${viewer.firstName}'s workspace` : undefined}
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
        title="Someone else renamed the workspace"
        {...conflict}
        onLoadLatest={name.loadLatest}
      />
    </form>
  );
}
