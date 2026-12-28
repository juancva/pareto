"use client";

import { useQuery } from "@tanstack/react-query";
import { createClient } from "@repo/db";

import { appSettingsQueryOptions } from "./queries/app-settings";

export function useAppSettings() {
  return useQuery(appSettingsQueryOptions(createClient()));
}
