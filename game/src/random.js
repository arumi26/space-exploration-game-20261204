// A tiny seeded random source (mulberry32): the same seed always deals the same starfield,
// the same asteroid drift and the same screenshots, while a fresh game still varies.
export function createRandom(seed) {
  let state = seed >>> 0;
  function next() {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  return {
    next,
    /** A float in [min, max). */
    range(min, max) { return min + next() * (max - min); },
    /** An integer in [min, max]. */
    int(min, max) { return Math.floor(this.range(min, max + 1)); },
    /** One element of `items`, in seed order. */
    pick(items) { return items[Math.floor(next() * items.length)]; },
  };
}
