"use client";

import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ERROR_TEXT, errorText } from "@repo/db/errors";
import { organizationKeys, useMyOrganizations, type MyOrganization } from "@repo/hooks";
import { isNamedBy, type PublicIdSelector } from "@repo/utils";

import { ErrorState } from "@/components/error-state";
import { OrganizationNotice } from "@/components/organizations/organization-notice";
import { rememberLastOrganization } from "@/lib/organizations/last-visited";

interface OrganizationGateProps {
  selector: PublicIdSelector;
  children: React.ReactNode;
}

export function OrganizationGate({ selector, children }: OrganizationGateProps) {
  const { data: organizations, error, isFetching, isPaused, refetch } = useMyOrganizations();
  const current = organizations?.find((candidate) => isNamedBy(candidate, selector));
  const isMember = current !== undefined;
  const [lastSeen, setLastSeen] = useState<MyOrganization>();
  if (current && current !== lastSeen) setLastSeen(current);
  useRememberVisit(current);

  const readFailed = error !== null || isPaused;
  const [isRefused, setIsRefused] = useState(false);
  if (!isRefused && !isMember && !isFetching && !readFailed) setIsRefused(true);

  if (isMember) return children;
  if (!isRefused && isFetching) return null;
  if (!isRefused && readFailed) {
    return <CouldNotRead error={error} onRetry={() => refetch()} />;
  }

  return <Refusal lastSeen={lastSeen} next={organizations?.[0]} />;
}

function useRememberVisit(organization: MyOrganization | undefined) {
  const id = organization?.id;
  useEffect(() => {
    if (id) rememberLastOrganization(id);
  }, [id]);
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

interface RefusalProps {
  lastSeen?: MyOrganization;
  next?: MyOrganization;
}

function Refusal({ lastSeen, next }: RefusalProps) {
  const queryClient = useQueryClient();
  const closedId = lastSeen?.id;
  useEffect(() => {
    if (closedId) queryClient.removeQueries({ queryKey: organizationKeys.one(closedId) });
  }, [closedId, queryClient]);

  return lastSeen === undefined ? (
    <OrganizationNotice
      title="This organization is not available to you"
      description="The link is wrong, or you are not a member."
      next={next}
    />
  ) : (
    <OrganizationNotice
      title={`You no longer have access to ${lastSeen.name}`}
      description="You are not a member anymore, or the organization no longer exists."
      next={next}
    />
  );
}
