/**
 * Mulberry32 PRNG — fast, deterministic, good statistical quality.
 * Returns [0, 1) float and the next PRNG state.
 * Pure function: same input always produces same output.
 */
export function prngNext(state: number): [number, number] {
  let t = (state + 0x6d2b79f5) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1) >>> 0;
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61) >>> 0;
  t = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  const nextState = (state + 0x6d2b79f5) >>> 0;
  return [t, nextState];
}
