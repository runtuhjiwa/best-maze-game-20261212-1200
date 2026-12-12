// A tiny seeded random source (mulberry32). Every maze, speckle of moss and
// staged screenshot scene is reproducible from its seed, so a run can be
// replayed and a screenshot always shows the same frame.

export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return {
    /** Next float in [0, 1). */
    next() {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    /** Integer in [0, bound). */
    int(bound) {
      return Math.floor(this.next() * bound);
    },
    /** One element of `items`. */
    pick(items) {
      return items[this.int(items.length)];
    },
    /** In-place Fisher–Yates shuffle; returns the array. */
    shuffle(items) {
      for (let i = items.length - 1; i > 0; i -= 1) {
        const j = this.int(i + 1);
        [items[i], items[j]] = [items[j], items[i]];
      }
      return items;
    },
  };
}

/** Stable 0..1 hash of two integers — per-cell decoration that never flickers. */
export function cellHash(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
