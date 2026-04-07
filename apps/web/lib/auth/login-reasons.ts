/** Reasons that block all login methods and show a dedicated state screen. */
export const BLOCKING_REASONS = new Set(["deactivated"]);

/** Messages for each blocking reason. */
export const REASON_MESSAGES: Record<string, { title: string; description: string }> = {
  deactivated: {
    title: "Account deactivated",
    description:
      "Your account has been deactivated. Your data is kept safe and can be restored by contacting support.",
  },
};
