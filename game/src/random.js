// A small seeded random number generator (mulberry32): the same seed gives the same world,
// which is what makes the screenshot scenes repeatable.

export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A cheap deterministic value-noise field over the world, for grass patches and clearings. */
export function makeNoise(random) {
  const grid = 32;
  const cell = 80;
  const values = [];
  for (let index = 0; index < (grid + 1) * (grid + 1); index += 1) values.push(random());
  function at(ix, iy) {
    const x = Math.min(grid, Math.max(0, ix));
    const y = Math.min(grid, Math.max(0, iy));
    return values[y * (grid + 1) + x];
  }
  function smooth(t) {
    return t * t * (3 - 2 * t);
  }
  return function noise(x, y) {
    const gx = x / cell;
    const gy = y / cell;
    const ix = Math.floor(gx);
    const iy = Math.floor(gy);
    const fx = smooth(gx - ix);
    const fy = smooth(gy - iy);
    const a = at(ix, iy);
    const b = at(ix + 1, iy);
    const c = at(ix, iy + 1);
    const d = at(ix + 1, iy + 1);
    return (a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy) * 2 - 1;
  };
}
