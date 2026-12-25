import { isIP } from "node:net";

export function getClientIp(headers: { get(name: string): string | null }): string | null {
  const address = headers.get("x-forwarded-for")?.trim() ?? "";
  const isStorable = isIP(address) !== 0 && !address.includes("%");
  return isStorable ? address : null;
}
