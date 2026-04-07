import { updateSession } from "@/lib/supabase/proxy";
import { type NextRequest } from "next/server";

// ARCHITECTURE NOTE — why deactivation is NOT enforced here:
//
// proxy.ts runs on every request and uses getClaims() (JWT-only, zero DB
// round-trips). The JWT does NOT contain is_active, so checking deactivation
// here would require a database call on every request — which violates the
// session proxy pattern and degrades performance significantly.
//
// Deactivation enforcement belongs in the Server Component layer via
// requireActiveUser() from lib/auth/guards.ts. That function calls
// get_my_profile() once per page render, not on every asset request.
// Enforce it at the top of any protected page or layout that cares about
// deactivation state.

export async function proxy(request: NextRequest) {
  return await updateSession(request);
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - images - .svg, .png, .jpg, .jpeg, .gif, .webp
     * Feel free to modify this pattern to include more paths.
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
