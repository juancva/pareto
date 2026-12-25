interface ReasonMessage {
  title: string;
  description: string;
}

export const BLOCKING_REASONS = new Set(["deactivated"]);

export const REASON_MESSAGES: ReadonlyMap<string, ReasonMessage> = new Map([
  [
    "deactivated",
    {
      title: "Account deactivated",
      description:
        "Your account has been deactivated. Your data is kept safe and can be restored by contacting support.",
    },
  ],
  ["session-ended", { title: "Your session ended", description: "Please log in again." }],
]);
