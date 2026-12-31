/**
 * @file src/engine/prng.ts
 * @brief Deterministic seeded pseudo-random utilities (Mulberry32).
 */

/**
 * Creates a deterministic PRNG returning floats in [0, 1).
 */
export function createPrng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Selects one element from a non-empty array using the provided PRNG.
 */
export function pickOne<T>(items: readonly T[], rand: () => number): T {
  const index = Math.floor(rand() * items.length);
  return items[Math.min(index, items.length - 1)];
}

/**
 * Generates a fresh 32-bit unsigned seed for variation re-rolls.
 */
export function createRandomSeed(): number {
  return (Math.floor(Math.random() * 0xffffffff) >>> 0) || 1;
}
