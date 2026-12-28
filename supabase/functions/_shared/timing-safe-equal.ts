const ENCODER = new TextEncoder();

export function timingSafeEqual(a: string, b: string): boolean {
  const aBytes = ENCODER.encode(a);
  const bBytes = ENCODER.encode(b);
  const len = Math.max(aBytes.length, bBytes.length);
  let diff = aBytes.length ^ bBytes.length;
  for (let i = 0; i < len; i++) {
    diff |= (aBytes[i] ?? 0) ^ (bBytes[i] ?? 0);
  }
  return diff === 0;
}
