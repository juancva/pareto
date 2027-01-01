import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { ThemeProvider } from "next-themes";
import { PostHogProvider } from "@/components/providers/posthog-provider";
import { QueryProvider } from "@/components/providers/query-provider";
import { Toaster } from "@/components/ui/sonner";
import { CookieConsentBanner } from "@/components/cookie-consent-banner";
import { DevToolbarSlot } from "@/components/dev-toolbar/dev-toolbar-slot";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { brand } from "@/lib/brand";
import { env } from "@/lib/env";
import "./globals.css";

const defaultUrl = env.NEXT_PUBLIC_SITE_URL;

export const metadata: Metadata = {
  metadataBase: new URL(defaultUrl),
  title: { template: `%s | ${brand.appName}`, default: brand.appName },
  description:
    "Next.js + Supabase boilerplate with secure defaults and best practices baked in, not bolted on.",
};

export const viewport: Viewport = { interactiveWidget: "resizes-content" };

const inter = Inter({
  variable: "--font-sans",
  display: "swap",
  subsets: ["latin"],
});

const BELOW_THE_HEADER = { top: 76 };
const BELOW_THE_PHONE_HEADER = { top: 116 };

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className={inter.variable}>
      <body
        className="bg-background text-foreground font-sans antialiased"
        suppressHydrationWarning
      >
        <a
          href="#main-content"
          className="focus-visible:bg-background focus-visible:text-foreground focus-visible:ring-ring sr-only focus-visible:not-sr-only focus-visible:absolute focus-visible:z-50 focus-visible:p-4 focus-visible:ring-2 focus-visible:outline-none"
        >
          Skip to content
        </a>
        <PostHogProvider>
          <QueryProvider>
            <ThemeProvider
              attribute="class"
              defaultTheme="system"
              enableSystem
              disableTransitionOnChange
            >
              <NuqsAdapter defaultOptions={{ history: "push" }}>{children}</NuqsAdapter>
              <CookieConsentBanner />
              <DevToolbarSlot />
              <Toaster
                richColors
                closeButton
                position="top-right"
                offset={BELOW_THE_HEADER}
                mobileOffset={BELOW_THE_PHONE_HEADER}
              />
            </ThemeProvider>
          </QueryProvider>
        </PostHogProvider>
      </body>
    </html>
  );
}
