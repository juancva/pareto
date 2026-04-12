// Use this when:
//   - Web-only form that passes the 2-year test (>= 95% certainty will NEVER need mobile)
//   - Admin settings, internal tools, or web-only configuration screens
//   - Progressive enhancement is a requirement (works without JavaScript)
//   - Tight RSC + form integration with minimal boilerplate
//
// Don't use this when:
//   - The project has apps/mobile/ AND the feature might need mobile access: use Edge Function
//   - Webhooks or any external service callback: use supabase/functions/ instead
//   - The action does SQL-only reads/writes with no transformation: use RPC instead
//   - You are unsure about future mobile needs: default to Edge Function (safe choice)
//
// WARNING: Server Actions are RSC-bound and cookie-based. Expo cannot call them.
// See: agent-os/standards/global/backend-layer-selection.md (2-year test)

"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

// ---------------------------------------------------------------------------
// Server Action (define in a separate file or inline with 'use server')
// ---------------------------------------------------------------------------

// In a real implementation, move this to a separate file:
// apps/web/app/(app)/portal/actions.ts
//
// 'use server'
// import { createClient } from '@/lib/supabase/server'
// import { revalidatePath } from 'next/cache'
//
// export async function updateExampleSetting(
//   prevState: { error?: string; success?: string },
//   formData: FormData
// ): Promise<{ error?: string; success?: string }> {
//   const supabase = await createClient()
//
//   // Auth: Server Actions run as the logged-in user (session from cookie)
//   const { data: { user } } = await supabase.auth.getUser()
//   if (!user) return { error: 'Unauthorized' }
//
//   const value = formData.get('value') as string
//   if (!value?.trim()) return { error: 'Value is required' }
//
//   // Prefer RPC for DB mutations (RLS enforced, no raw .from() writes)
//   const { error } = await supabase.rpc('update_example_setting', {
//     p_key: 'example_key',
//     p_value: value.trim(),
//   })
//
//   if (error) return { error: 'Failed to save. Please try again.' }
//
//   revalidatePath('/portal')
//   return { success: 'Saved successfully.' }
// }

// ---------------------------------------------------------------------------
// Placeholder action for this example file
// ---------------------------------------------------------------------------
async function updateExampleSetting(
  _prevState: { error?: string; success?: string },
  formData: FormData,
): Promise<{ error?: string; success?: string }> {
  "use server";
  // Replace with real RPC call
  const value = formData.get("value") as string;
  if (!value?.trim()) return { error: "Value is required" };
  return { success: "Saved successfully." };
}

// ---------------------------------------------------------------------------
// Client component that wires the form to the Server Action
// ---------------------------------------------------------------------------
export function ExampleServerActionForm() {
  const [state, action, isPending] = useActionState(updateExampleSetting, {});

  return (
    <form action={action} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="value">Setting value</Label>
        <Input
          id="value"
          name="value"
          placeholder="Enter a value"
          disabled={isPending}
          aria-describedby={state.error ? "value-error" : undefined}
        />
        {state.error && (
          <p id="value-error" className="text-destructive text-sm">
            {state.error}
          </p>
        )}
        {state.success && (
          <p className="text-sm text-green-600 dark:text-green-400">{state.success}</p>
        )}
      </div>

      <Button type="submit" disabled={isPending} className="w-fit">
        {isPending ? "Saving..." : "Save"}
      </Button>
    </form>
  );
}
