import { after } from "next/server";

export function keepServerAliveUntil(work: Promise<void>): void {
  try {
    after(work);
  } catch {
    return;
  }
}
