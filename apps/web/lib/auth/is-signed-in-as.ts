import { createClient } from "@repo/db";

export async function isSignedInAs(userId: string): Promise<boolean> {
  const { data, error } = await createClient().auth.getSession();
  if (error) throw error;
  return data.session?.user.id === userId;
}
