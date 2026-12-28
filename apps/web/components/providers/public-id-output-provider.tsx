"use client";

import { createContext, useContext } from "react";
import { DEFAULT_PUBLIC_ID_OUTPUT, type PublicIdOutput } from "@repo/utils";

const PublicIdOutputContext = createContext<PublicIdOutput>(DEFAULT_PUBLIC_ID_OUTPUT);

export const PublicIdOutputProvider = PublicIdOutputContext.Provider;

export const usePublicIdOutput = () => useContext(PublicIdOutputContext);
