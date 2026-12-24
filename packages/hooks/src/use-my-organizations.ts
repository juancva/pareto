"use client";

import { useQuery } from "@tanstack/react-query";
import { createClient } from "@repo/db";

import { organizationKeys } from "./query-keys/organizations";
import { myOrganizationsQueryOptions } from "./queries/organizations";
import { personalChannel } from "./subscribe-to-broadcast";
import { useRealtimeChannel } from "./use-realtime-channel";

export function useMyOrganizations() {
  useRealtimeChannel({
    channel: personalChannel,
    event: "organizations_changed",
    invalidateKey: organizationKeys.all,
    alsoOnConnect: true,
  });

  return useQuery(myOrganizationsQueryOptions(createClient()));
}
