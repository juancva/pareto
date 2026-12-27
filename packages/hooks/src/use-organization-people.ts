"use client";

import { useQuery } from "@tanstack/react-query";
import { createClient } from "@repo/db";

import {
  organizationInvitationsQueryOptions,
  organizationMembersQueryOptions,
  type OrganizationMembersParams,
} from "./queries/organization-people";

export function useOrganizationMembers(organizationId: string, params: OrganizationMembersParams) {
  return useQuery(organizationMembersQueryOptions(createClient(), organizationId, params));
}

export function useOrganizationInvitations(organizationId: string) {
  return useQuery(organizationInvitationsQueryOptions(createClient(), organizationId));
}
