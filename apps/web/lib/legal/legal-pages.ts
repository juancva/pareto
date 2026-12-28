import type { ConsentDocumentType } from "@repo/types/auth";

export const LEGAL_SLUGS = ["terms", "privacy"] as const;

export type LegalSlug = (typeof LEGAL_SLUGS)[number];

interface LegalPageInfo {
  title: string;
  documentType: ConsentDocumentType;
  publicDescription: string;
  editorDescription: string;
}

export const LEGAL_PAGES: Record<LegalSlug, LegalPageInfo> = {
  terms: {
    title: "Terms of service",
    documentType: "terms_of_service",
    publicDescription: "Terms of service for using this application.",
    editorDescription: "Define the terms and conditions for using your application.",
  },
  privacy: {
    title: "Privacy policy",
    documentType: "privacy_policy",
    publicDescription: "Learn how we collect, use, and protect your personal data.",
    editorDescription: "Describe how your application collects, uses, and protects user data.",
  },
};

export const legalPath = (slug: LegalSlug) => `/legal/${slug}`;

export const findLegalSlug = (text: string) => LEGAL_SLUGS.find((slug) => slug === text);
