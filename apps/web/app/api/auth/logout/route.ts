import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { logError } from "@/lib/logging";

export async function POST() {
  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signOut();
    if (error) {
      void logError("auth.logout", "signOut returned error", { message: error.message });
    }
  } catch (err) {
    void logError("auth.logout", "signOut threw", {
      message: err instanceof Error ? err.message : String(err),
    });
  }
  return NextResponse.json({ ok: true });
}
