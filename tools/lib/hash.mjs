/**
 * Deterministic procedural hash in [0, 1). Same math as the original generator,
 * kept in its own module so every generator can share it.
 */
export function hash(x, y, s = 0) {
  let n = (x * 374761393 + y * 668265263 + s * 1274126177) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
