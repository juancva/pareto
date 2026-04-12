/** Derives display initials from profile name fields with a fallback cascade. */
export function getInitials(
  firstName?: string | null,
  lastName?: string | null,
  email?: string | null,
): string {
  const f = firstName?.trim() ?? "";
  const l = lastName?.trim() ?? "";
  const e = email?.trim() ?? "";

  if (f && l) return (f[0] + l[0]).toUpperCase();
  if (f.length >= 2) return f.slice(0, 2).toUpperCase();
  if (f) return f[0].toUpperCase();
  if (l.length >= 2) return l.slice(0, 2).toUpperCase();
  if (l) return l[0].toUpperCase();
  if (e) return e[0].toUpperCase();
  return "U";
}
