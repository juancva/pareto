/**
 * Admin audit logs screen.
 *
 * Mirrors web /admin/audit-logs: paginated, realtime-invalidating view of the
 * audit_logs table. Role gate handled by admin/_layout.tsx.
 *
 * Realtime: useAdminAuditLogs subscribes to the "admin-audit-logs-updates"
 * broadcast channel and invalidates on "audit_log_created" events. The query
 * uses staleTime: REALTIME, so the broadcast is the freshness source. No
 * additional subscription is needed here.
 *
 * Pagination: cursor-based, mirroring the web table. A cursor stack tracks
 * Previous/Next navigation through pages returned by get_admin_audit_logs.
 */
import { useAdminAuditLogs, type AuditLogEntry } from "@pareto/hooks";
import React, { useCallback, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  type ListRenderItem,
  Pressable,
  RefreshControl,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { Text } from "@/components/ui/text";

const PAGE_SIZE = 10;
const ItemSeparator = () => <View className="h-2" />;

const ENTRY_DATE_FORMAT: Intl.DateTimeFormatOptions = {
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
};

function actorLabel(entry: AuditLogEntry): string {
  const first = entry.userFirstName?.trim() ?? "";
  const last = entry.userLastName?.trim() ?? "";
  const fullName = `${first} ${last}`.trim();
  return fullName || entry.userEmail || "System";
}

interface AuditLogRowProps {
  item: AuditLogEntry;
}

const AuditLogRow = React.memo(function AuditLogRow({ item }: AuditLogRowProps) {
  const parsed = new Date(item.createdAt);
  const when = Number.isNaN(parsed.getTime())
    ? "Unknown date"
    : parsed.toLocaleString("en-US", ENTRY_DATE_FORMAT);
  const actor = actorLabel(item);
  const entity = item.entityType
    ? item.entityId
      ? `${item.entityType} · ${item.entityId.slice(0, 8)}`
      : item.entityType
    : null;

  return (
    <View
      className="flex flex-col gap-1 rounded-xl bg-card p-4"
      accessible
      accessibilityRole="text"
      accessibilityLabel={`${item.action} by ${actor} at ${when}`}
    >
      <View className="flex flex-row items-center justify-between gap-2">
        <Text className="flex-1 font-medium text-card-foreground" numberOfLines={1}>
          {item.action}
        </Text>
        <View className="rounded-full bg-primary/10 px-2 py-1">
          <Text className="text-xs font-medium text-primary">{actor}</Text>
        </View>
      </View>
      {entity ? (
        <Text className="text-xs text-muted-foreground" numberOfLines={1}>
          {entity}
        </Text>
      ) : null}
      <Text className="text-xs text-muted-foreground">{when}</Text>
    </View>
  );
});

export default function AdminAuditLogsScreen() {
  // Cursor stack uses (string | null) to avoid the empty-string sentinel.
  // null = first page; strings = cursors returned by the RPC.
  const [cursorStack, setCursorStack] = useState<(string | null)[]>([]);
  const [currentCursor, setCurrentCursor] = useState<string | null>(null);

  const { data, isLoading, isRefetching, error, refetch } = useAdminAuditLogs({
    cursor: currentCursor,
    pageSize: PAGE_SIZE,
  });

  const entries = data?.data ?? [];
  const hasNext = data?.hasMore ?? false;
  const hasPrevious = cursorStack.length > 0;
  // While a page is in-flight, freeze navigation: data still reflects the previous
  // cursor, so a second Next press would push the same currentCursor twice and desync
  // the stack. Realtime invalidation can also leave data temporarily stale relative
  // to currentCursor; freezing keeps stack and request in lockstep.
  const isPaginating = isLoading || isRefetching;

  const handleNext = useCallback(() => {
    if (isPaginating || !data?.nextCursor) return;
    setCursorStack((prev) => [...prev, currentCursor]);
    setCurrentCursor(data.nextCursor);
  }, [data?.nextCursor, currentCursor, isPaginating]);

  const handlePrevious = useCallback(() => {
    if (isPaginating || cursorStack.length === 0) return;
    setCurrentCursor(cursorStack[cursorStack.length - 1] ?? null);
    setCursorStack((prev) => prev.slice(0, -1));
  }, [cursorStack, isPaginating]);

  const renderItem = useCallback<ListRenderItem<AuditLogEntry>>(
    ({ item }) => <AuditLogRow item={item} />,
    [],
  );

  if (isLoading) {
    return (
      <SafeAreaView className="flex-1 bg-background" edges={["bottom"]}>
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator accessibilityLabel="Loading audit logs" />
        </View>
      </SafeAreaView>
    );
  }

  if (error) {
    return (
      <SafeAreaView className="flex-1 bg-background" edges={["bottom"]}>
        <View className="flex-1 items-center justify-center gap-4 px-6">
          <Text className="text-destructive">Could not load audit logs.</Text>
          <Pressable
            onPress={() => refetch()}
            className="min-h-11 min-w-11 items-center justify-center rounded-lg bg-primary px-4 py-2"
            accessibilityRole="button"
            accessibilityLabel="Retry loading audit logs"
          >
            <Text className="font-medium text-primary-foreground">Retry</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  if (entries.length === 0) {
    return (
      <SafeAreaView className="flex-1 bg-background" edges={["bottom"]}>
        <View className="flex-1 items-center justify-center px-6">
          <Text className="text-muted-foreground">No audit logs found.</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-background" edges={["bottom"]}>
      <FlatList
        data={entries}
        keyExtractor={(item) => item.id}
        contentContainerClassName="px-4 py-4"
        ItemSeparatorComponent={ItemSeparator}
        renderItem={renderItem}
        initialNumToRender={PAGE_SIZE}
        removeClippedSubviews
        refreshControl={
          <RefreshControl refreshing={isRefetching} onRefresh={() => refetch()} />
        }
        ListFooterComponent={
          <View className="mt-4 flex flex-row items-center justify-between gap-2">
            <Pressable
              onPress={handlePrevious}
              disabled={!hasPrevious || isPaginating}
              className={`min-h-11 min-w-11 flex-1 items-center justify-center rounded-lg px-4 py-2 ${
                hasPrevious && !isPaginating ? "bg-secondary" : "bg-muted"
              }`}
              accessibilityRole="button"
              accessibilityLabel="Previous page"
              accessibilityState={{ disabled: !hasPrevious || isPaginating }}
            >
              <Text
                className={
                  hasPrevious && !isPaginating
                    ? "font-medium text-secondary-foreground"
                    : "font-medium text-muted-foreground"
                }
              >
                Previous
              </Text>
            </Pressable>
            <Pressable
              onPress={handleNext}
              disabled={!hasNext || isPaginating}
              className={`min-h-11 min-w-11 flex-1 items-center justify-center rounded-lg px-4 py-2 ${
                hasNext && !isPaginating ? "bg-primary" : "bg-muted"
              }`}
              accessibilityRole="button"
              accessibilityLabel="Next page"
              accessibilityState={{ disabled: !hasNext || isPaginating }}
            >
              <Text
                className={
                  hasNext && !isPaginating
                    ? "font-medium text-primary-foreground"
                    : "font-medium text-muted-foreground"
                }
              >
                Next
              </Text>
            </Pressable>
          </View>
        }
      />
    </SafeAreaView>
  );
}
