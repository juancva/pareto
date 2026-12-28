"use client";

import { useQuery } from "@tanstack/react-query";
import { createClient } from "@repo/db";

import { legalPagesQueryOptions } from "./queries/legal";

function useLegalPages() {
  return useQuery(legalPagesQueryOptions(createClient()));
}

export { useLegalPages };
