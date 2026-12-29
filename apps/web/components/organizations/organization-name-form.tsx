"use client";

import type { MyOrganization } from "@repo/hooks";
import { organizationNameSchema } from "@repo/validators";

import { NameForm } from "@/components/name-form";
import { toast } from "@/components/ui/sonner";
import { useRenameOrganization } from "@/lib/hooks/use-manage-organization";

export function OrganizationNameForm({ organization }: { organization: MyOrganization }) {
  const rename = useRenameOrganization(organization.id);

  return (
    <div className="max-w-xl">
      <NameForm
        id="organization-name"
        label="Name"
        conflictTitle="Someone else renamed the organization"
        schema={organizationNameSchema}
        saved={organization}
        change={rename}
        onSave={rename.mutate}
        onSaved={() => toast.success("Organization renamed")}
      />
    </div>
  );
}
