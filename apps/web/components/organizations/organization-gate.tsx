"use client";

import { useEffect, useState } from "react";
import { ERROR_TEXT, errorText } from "@repo/db/errors";
import { useMyOrganizations } from "@repo/hooks";

import { ErrorState } from "@/components/error-state";
import { OrganizationNotice } from "@/components/organizations/organization-notice";
import { rememberLastOrganization } from "@/lib/organizations/last-visited";

interface OrganizationGateProps {
  organizationId: string;
  children: React.ReactNode;
}

export function OrganizationGate({ organizationId, children }: OrganizationGateProps) {
  const { data: organizations, error, isFetching, isPaused, refetch } = useMyOrganizations();
  const current = organizations?.find(({ id }) => id === organizationId);
  const isMember = current !== undefined;
  const [lastName, setLastName] = useState<string>();
  if (current && current.name !== lastName) setLastName(current.name);

  useEffect(() => {
    if (isMember) rememberLastOrganization(organizationId);
  }, [isMember, organizationId]);

  const readFailed = error !== null || isPaused;
  const [isRefused, setIsRefused] = useState(false);
  if (!isRefused && !isMember && !isFetching && !readFailed) setIsRefused(true);

  if (isMember) return children;
  if (!isRefused && isFetching) return null;
  if (!isRefused && readFailed) {
    return <CouldNotRead error={error} onRetry={() => refetch()} />;
  }

  return <Refusal lastName={lastName} next={organizations?.[0]} />;
}

function CouldNotRead({ error, onRetry }: { error: Error | null; onRetry: () => void }) {
  return (
    <div className="flex p-4 lg:p-8">
      <ErrorState
        title="Could not load your organizations"
        description={error ? errorText(error) : ERROR_TEXT.network}
        onRetry={onRetry}
      />
    </div>
  );
}

function Refusal({ lastName, next }: { lastName?: string; next?: { id: string; name: string } }) {
  return lastName === undefined ? (
    <OrganizationNotice
      title="This organization is not available to you"
      description="The link is wrong, or you are not a member."
      next={next}
    />
  ) : (
    <OrganizationNotice
      title={`You no longer have access to ${lastName}`}
      description="Someone removed you, or the organization no longer exists."
      next={next}
    />
  );
}
