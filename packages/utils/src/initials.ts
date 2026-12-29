export function getInitials(
  firstName?: string | null,
  lastName?: string | null,
  email?: string | null,
): string {
  const f = firstName?.trim() ?? "";
  const l = lastName?.trim() ?? "";
  const e = email?.trim() ?? "";

  if (f && l) return (f.charAt(0) + l.charAt(0)).toUpperCase();
  if (f.length >= 2) return f.slice(0, 2).toUpperCase();
  if (f) return f.charAt(0).toUpperCase();
  if (l.length >= 2) return l.slice(0, 2).toUpperCase();
  if (l) return l.charAt(0).toUpperCase();
  if (e) return e.charAt(0).toUpperCase();
  return "U";
}

interface Person {
  firstName: string | null;
  lastName: string | null;
  email: string;
}

export function personName({ firstName, lastName, email }: Person): string {
  const name = [firstName?.trim(), lastName?.trim()].filter(Boolean).join(" ");
  return name || email;
}
