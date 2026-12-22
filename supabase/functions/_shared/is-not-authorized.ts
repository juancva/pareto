const INSUFFICIENT_PRIVILEGE = "42501";
const NO_ACTIVE_USER = "28000";

export function isNotAuthorized(error: { code?: string }): boolean {
  return error.code === INSUFFICIENT_PRIVILEGE || error.code === NO_ACTIVE_USER;
}
