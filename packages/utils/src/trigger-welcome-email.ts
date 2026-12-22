export type TriggerWelcomeEmailResult = {
  ok: boolean;
  skipped?: boolean;
  provider_id?: string;
};

export async function triggerWelcomeEmail(
  accessToken: string,
  baseUrl: string,
): Promise<TriggerWelcomeEmailResult> {
  try {
    const res = await fetch(`${baseUrl}/api/auth/post-signup-email`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
    });
    if (!res.ok) {
      return { ok: false };
    }
    const body = (await res.json()) as TriggerWelcomeEmailResult;
    return body;
  } catch {
    return { ok: false };
  }
}
