// Re-export shim: avatar adapter moved to @pareto/storage for cross-platform sharing.
// All imports in apps/web continue to work transparently.
export { uploadAvatar, getPublicAvatarUrl, getClientSignedUrl } from "@pareto/storage";
