"use client";

import { useQuery } from "@tanstack/react-query";
import { createClient } from "@repo/db";

import { adminAuditLogsQueryOptions, type AuditLogParams } from "./queries/admin-audit-logs";
import { adminUsersQueryOptions, type AdminUsersParams } from "./queries/admin-users";
import { appInvitationsQueryOptions, type AppInvitationsParams } from "./queries/app-invitations";
import { appSettingsQueryOptions } from "./queries/app-settings";
import {
  emailHistoryQueryOptions,
  emailTemplatesQueryOptions,
  emailVersionQueryOptions,
} from "./queries/email-templates";
import { legalPagesQueryOptions } from "./queries/legal";
import {
  organizationInvitationsQueryOptions,
  organizationMembersQueryOptions,
  type OrganizationMembersParams,
} from "./queries/organization-people";
import { myInvitationQueryOptions, myOrganizationsQueryOptions } from "./queries/organizations";
import { profileQueryOptions } from "./queries/profile";

export function useAdminAuditLogs(params: AuditLogParams) {
  return useQuery(adminAuditLogsQueryOptions(createClient(), params));
}

export function useAdminUsers(params: AdminUsersParams) {
  return useQuery(adminUsersQueryOptions(createClient(), params));
}

export function useAppInvitations(params: AppInvitationsParams) {
  return useQuery(appInvitationsQueryOptions(createClient(), params));
}

export function useAppSettings() {
  return useQuery(appSettingsQueryOptions(createClient()));
}

export function useEmailHistory(key: string, cursor: string | null) {
  return useQuery(emailHistoryQueryOptions(createClient(), key, cursor));
}

export function useEmailVersion(key: string, version: number) {
  return useQuery(emailVersionQueryOptions(createClient(), key, version));
}

export function useEmailTemplates() {
  return useQuery(emailTemplatesQueryOptions(createClient()));
}

export function useLegalPages() {
  return useQuery(legalPagesQueryOptions(createClient()));
}

export function useMyInvitation(code: string, { enabled = true } = {}) {
  return useQuery(myInvitationQueryOptions(createClient(), code, { enabled }));
}

export function useMyOrganizations({ enabled = true } = {}) {
  return useQuery(myOrganizationsQueryOptions(createClient(), { enabled }));
}

export function useOrganizationInvitations(organizationId: string) {
  return useQuery(organizationInvitationsQueryOptions(createClient(), organizationId));
}

export function useOrganizationMembers(organizationId: string, params: OrganizationMembersParams) {
  return useQuery(organizationMembersQueryOptions(createClient(), organizationId, params));
}

export function useProfile() {
  return useQuery(profileQueryOptions(createClient()));
}
