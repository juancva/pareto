export function isOutage({ status }: { status?: number }): boolean {
  const neverAnswered = status === 0;
  return neverAnswered || (status !== undefined && status >= 500);
}
