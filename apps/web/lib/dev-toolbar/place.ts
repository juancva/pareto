export type ToolbarPlace = "local";

const THIS_MACHINE = ["127.0.0.1", "localhost", "[::1]"];

function isOnThisMachine(address = ""): boolean {
  return URL.canParse(address) && THIS_MACHINE.includes(new URL(address).hostname);
}

export function toolbarPlace(): ToolbarPlace | null {
  const isLocalCopy =
    process.env.NODE_ENV === "development" &&
    !process.env.VERCEL_ENV &&
    isOnThisMachine(process.env.NEXT_PUBLIC_SUPABASE_URL);
  return isLocalCopy ? "local" : null;
}
