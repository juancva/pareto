export const RECOVERY = {
  confirmWithinMs: 5_000,
  firstWaitMs: 1_000,
  longestWaitMs: 60_000,
  waitVariation: 0.5,
  steadyAfterMs: 60_000,
  reconnectSpreadMs: 5_000,
  groupNoticesMs: 250,
  serverCacheClearsInMs: 1_000,
} as const;
