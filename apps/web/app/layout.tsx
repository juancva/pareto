import type { Metadata } from "next";
import { Geist } from "next/font/google";
import { ThemeProvider } from "next-themes";
import { PostHogProvider } from "@/components/providers/posthog-provider";
import { QueryProvider } from "@/components/providers/query-provider";
import { Toaster } from "@/components/ui/sonner";
import { CookieConsentBanner } from "@/components/cookie-consent-banner";
import { RealtimeRefreshListener } from "@/components/realtime/realtime-refresh-listener";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { getPublicAppSettings } from "@/lib/settings/get-public-app-settings";
import { env } from "@/lib/env";
import "./globals.css";

// NEXT_PUBLIC_SITE_URL is the SSoT: Zod-validated as a required URL in lib/env.ts
// so the scheme is guaranteed and a missing value crashes at boot, not at request.
const defaultUrl = env.NEXT_PUBLIC_SITE_URL;

export async function generateMetadata(): Promise<Metadata> {
  const { appName } = await getPublicAppSettings();
  return {
    metadataBase: new URL(defaultUrl),
    title: { template: `%s | ${appName}`, default: appName },
    description:
      "Next.js + Supabase boilerplate with secure defaults and best practices baked in, not bolted on.",
  };
}

const geistSans = Geist({
  variable: "--font-sans",
  display: "swap",
  subsets: ["latin"],
});

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className={geistSans.variable}>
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
              <NuqsAdapter>{children}</NuqsAdapter>
              <CookieConsentBanner />
              <RealtimeRefreshListener channel="app-settings-updates" event="settings_changed" />
              <Toaster richColors closeButton position="top-right" />
            </ThemeProvider>
          </QueryProvider>
        </PostHogProvider>
      </body>
    </html>
  );
}
