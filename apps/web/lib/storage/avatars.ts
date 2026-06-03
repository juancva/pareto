// Re-export shim: avatar adapter moved to @repo/storage for cross-platform sharing.
// All imports in apps/web continue to work transparently.
export { uploadAvatar, getPublicAvatarUrl } from "@repo/storage";
