/** Returns an error message if the password doesn't meet policy, null if valid. */
export function validatePassword(password: string): string | null {
  if (
    password.length < 8 ||
    !/[a-z]/.test(password) ||
    !/[A-Z]/.test(password) ||
    !/[0-9]/.test(password)
  ) {
    return "Password must be at least 8 characters and include uppercase, lowercase, and a number";
  }
  return null;
}
