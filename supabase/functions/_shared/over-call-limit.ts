export class OverCallLimit extends Error {
  constructor(readonly secondsToWait: string) {
    super("the caller is over the limit of the Data API");
    this.name = "OverCallLimit";
  }
}

export function throwIfOverCallLimit(error: { code: string; details: string }): void {
  if (error.code === "rate_limit_exceeded") throw new OverCallLimit(error.details);
}
