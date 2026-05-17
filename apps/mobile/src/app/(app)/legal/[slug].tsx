/**
 * Legal page screen (terms, privacy) -- mobile parity with
 * apps/web/app/legal/[slug]/page.tsx.
 *
 * Uses the canonical useLegalPages hook from @pareto/hooks (entity-hook
 * SSoT) which fetches via get_all_legal_pages RPC and subscribes to
 * realtime broadcasts. We pick the requested slug client-side from the
 * cached list, so navigating between pages is instant after first load.
 */
import { useLegalPages } from "@pareto/hooks";
import { useLocalSearchParams, useRouter, Stack } from "expo-router";
import { FileText } from "lucide-react-native";
import React, { useMemo } from "react";
import { ActivityIndicator, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { LegalHtmlRenderer } from "@/components/legal-html-renderer";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";

const VALID_SLUGS = ["terms", "privacy"] as const;
type LegalSlug = (typeof VALID_SLUGS)[number];

const SLUG_TITLES: Record<LegalSlug, string> = {
  terms: "Terms of Service",
  privacy: "Privacy Policy",
};

function isValidSlug(slug: string | undefined): slug is LegalSlug {
  return typeof slug === "string" && (VALID_SLUGS as readonly string[]).includes(slug);
}

function formatLongDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export default function LegalPageScreen() {
  const router = useRouter();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { data, isLoading, error, refetch } = useLegalPages();

  const page = useMemo(() => {
    if (!isValidSlug(slug) || !data) return null;
    return data.find((p) => p.slug === slug && p.isPublished) ?? null;
  }, [slug, data]);

  const screenTitle = isValidSlug(slug) ? SLUG_TITLES[slug] : "Not found";

  if (!isValidSlug(slug)) {
    return (
      <SafeAreaView className="flex-1 bg-background" edges={["bottom"]}>
        <Stack.Screen options={{ title: screenTitle }} />
        <View className="flex-1 items-center justify-center gap-3 px-6">
          <Text variant="h3">Page not found</Text>
          <Button variant="outline" size="lg" onPress={() => router.back()}>
            <Text>Go back</Text>
          </Button>
        </View>
      </SafeAreaView>
    );
  }

  if (isLoading) {
    return (
      <SafeAreaView className="flex-1 bg-background" edges={["bottom"]}>
        <Stack.Screen options={{ title: screenTitle }} />
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator accessibilityLabel="Loading page" />
        </View>
      </SafeAreaView>
    );
  }

  if (error) {
    return (
      <SafeAreaView className="flex-1 bg-background" edges={["bottom"]}>
        <Stack.Screen options={{ title: screenTitle }} />
        <View className="flex-1 items-center justify-center gap-4 px-6">
          <Text className="text-destructive">Could not load this page.</Text>
          <Button
            variant="outline"
            size="lg"
            onPress={() => refetch()}
            accessibilityLabel="Retry loading page"
          >
            <Text>Retry</Text>
          </Button>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["bottom"]}>
      <Stack.Screen options={{ title: screenTitle }} />
      <ScrollView contentContainerClassName="grow px-6 py-8">
        <View className="flex flex-col gap-2">
          <Text variant="h2" className="text-left">
            {page?.title ?? SLUG_TITLES[slug]}
          </Text>
          {page ? (
            <Text className="text-sm text-muted-foreground">
              Last updated {formatLongDate(page.updatedAt)}
            </Text>
          ) : null}
        </View>

        {page ? (
          <View className="mt-6">
            <LegalHtmlRenderer html={page.contentHtml} />
          </View>
        ) : (
          <View className="mt-6 flex flex-col items-center gap-3 rounded-lg border border-dashed border-border bg-muted/30 px-6 py-16">
            <View className="size-12 items-center justify-center rounded-full bg-muted">
              <FileText size={24} className="text-muted-foreground" />
            </View>
            <Text className="text-sm font-medium text-foreground">Not published yet</Text>
            <Text className="max-w-sm text-center text-sm text-muted-foreground">
              This page has not been published yet. Please check back later.
            </Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
