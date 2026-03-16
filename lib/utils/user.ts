/** Utilities for extracting display information from JWT claims. */

export interface UserInfo {
  email?: string | null;
  firstName?: string | null;
  lastName?: string | null;
}

/**
 * Derive 1-2 character initials with a 5-tier fallback:
 * firstName+lastName > firstName > lastName > email > "U"
 */
export function getInitials(info: UserInfo): string {
  const { firstName, lastName, email } = info;

  if (firstName && lastName) {
    return `${firstName[0]}${lastName[0]}`.toUpperCase();
  }
  if (firstName && firstName.length >= 2) {
    return firstName.slice(0, 2).toUpperCase();
  }
  if (lastName && lastName.length >= 2) {
    return lastName.slice(0, 2).toUpperCase();
  }
  if (firstName) return firstName[0].toUpperCase();
  if (lastName) return lastName[0].toUpperCase();
  if (email) return email[0].toUpperCase();
  return "U";
}

/**
 * Derive a human-readable display name with fallback chain:
 * fullName > firstName > lastName > email prefix > "User"
 */
export function getDisplayName(info: UserInfo): string {
  const { firstName, lastName, email } = info;

  if (firstName && lastName) return `${firstName} ${lastName}`;
  if (firstName) return firstName;
  if (lastName) return lastName;
  if (email) return email.split("@")[0];
  return "User";
}

/**
 * Map raw JWT claims to a structured UserInfo object.
 * Single source of truth for claim-to-field mapping.
 */
export function extractUserInfo(
  claims: Record<string, unknown>,
): UserInfo & { avatarUrl: string | null } {
  const metadata = (claims.user_metadata ?? {}) as Record<string, unknown>;

  return {
    email: (claims.email as string) ?? null,
    firstName: (metadata.first_name as string) ?? null,
    lastName: (metadata.last_name as string) ?? null,
    avatarUrl: (metadata.avatar_url as string) ?? null,
  };
}
