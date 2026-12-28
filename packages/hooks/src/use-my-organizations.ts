"use client";

import { useQuery } from "@tanstack/react-query";
import { createClient } from "@repo/db";

import { myInvitationQueryOptions, myOrganizationsQueryOptions } from "./queries/organizations";

export function useMyOrganizations({ enabled = true } = {}) {
  return useQuery(myOrganizationsQueryOptions(createClient(), { enabled }));
}

export function useMyInvitation(code: string, { enabled = true } = {}) {
  return useQuery(myInvitationQueryOptions(createClient(), code, { enabled }));
}
