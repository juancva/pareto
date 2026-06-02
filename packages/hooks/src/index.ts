// Every hook in this package uses React state/effects and must run on the
// client. Each hook file is marked with "use client" so Next.js App Router
// imports cross the server/client boundary cleanly when consumed from a Server
// Component. The directive is a no-op for Metro (mobile) and other bundlers
// that do not implement React Server Components.

// Query config
export * from "./query-config";

// Query keys
export * from "./query-keys/admin";
export * from "./query-keys/app-settings";
export * from "./query-keys/legal";
export * from "./query-keys/notifications";
export * from "./query-keys/profile";

// Query factories + DTO types + mappers (server-safe, no "use client")
export * from "./queries/legal";
export * from "./queries/profile";
export * from "./queries/app-settings";
export * from "./queries/notification-flags";
export * from "./queries/notifications";
export * from "./queries/admin-users";
export * from "./queries/admin-audit-logs";

// Hooks
export * from "./use-admin-audit-logs";
export * from "./use-admin-users";
export * from "./use-app-settings";
export * from "./use-legal-pages";
export * from "./use-notification-flags";
export * from "./use-notifications";
export * from "./use-profile";
export * from "./use-realtime-channel";
export * from "./use-realtime-profile";
export * from "./use-server-synced-field";
