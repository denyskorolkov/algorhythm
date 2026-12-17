/* A QR code for a short link, drawn as SVG, with no library: byte mode, error correction M, versions 1 to 6 (up to 106 bytes).
   It follows ISO/IEC 18004 the way Project Nayuki's QR Code generator lays it out. */
const QR_BLOCKS = [[16, 10, 1], [28, 16, 1], [44, 26, 1], [32, 18, 2], [43, 24, 2], [27, 16, 4]];   // data and check bytes of a block, and blocks
function qrGrid(text) {
  const bytes = [...new TextEncoder().encode(text)];
  const v = QR_BLOCKS.findIndex(([d, , n]) => d * n * 8 >= 12 + bytes.length * 8) + 1;
  if (!v) throw new Error("too long for a QR code here");
  const [per, check, blocks] = QR_BLOCKS[v - 1], room = per * blocks, size = 17 + 4 * v;
  // The message: mode, length, bytes, an end, then the two pad bytes in turn.
  const bits = [], put = (x, n) => { for (let i = n - 1; i >= 0; i--) bits.push((x >> i) & 1); };
  put(4, 4); put(bytes.length, 8); bytes.forEach((b) => put(b, 8)); put(0, Math.min(4, room * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((a, b) => a * 2 + b));
  for (let pad = 0xec; data.length < room; pad ^= 0xec ^ 0x11) data.push(pad);
  // Reed-Solomon check bytes for every block, then the blocks woven byte by byte.
  const mul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x; } return z; };
  const divisor = Array(check).fill(0);
  divisor[check - 1] = 1;
  for (let i = 0, root = 1; i < check; i++, root = mul(root, 2))
    for (let j = 0; j < check; j++) { divisor[j] = mul(divisor[j], root); if (j + 1 < check) divisor[j] ^= divisor[j + 1]; }
  const rest = (part) => { const r = Array(check).fill(0); for (const b of part) { const f = b ^ r.shift(); r.push(0); divisor.forEach((c, i) => (r[i] ^= mul(c, f))); } return r; };
  const parts = Array.from({ length: blocks }, (_, i) => data.slice(i * per, (i + 1) * per)), checks = parts.map(rest), all = [];
  for (let i = 0; i < per; i++) parts.forEach((p) => all.push(p[i]));
  for (let i = 0; i < check; i++) checks.forEach((c) => all.push(c[i]));
  // The fixed patterns: finders, timing lines, one alignment square, and room for the format bits.
  const dark = Array.from({ length: size }, () => Array(size).fill(false)), fixed = dark.map((row) => row.map(() => false));
  const set = (x, y, on) => { dark[y][x] = on; fixed[y][x] = true; };
  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]])
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const x = cx + dx, y = cy + dy, d = Math.max(Math.abs(dx), Math.abs(dy));
      if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, d !== 2 && d !== 4);
    }
  if (v > 1) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(size - 7 + dx, size - 7 + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  const format = (mask) => {
    let rem = mask;                                                   // level M is 00, so the five data bits are the mask alone
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const f = ((mask << 10) | rem) ^ 0x5412, bit = (i) => ((f >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i));
    set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
    set(8, size - 8, true);
  };
  format(0);
  // The data in two-column zigzags from the bottom right, around the fixed patterns.
  for (let right = size - 1, i = 0; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step++) for (let j = 0; j < 2; j++) {
      const x = right - j, y = ((right + 1) & 2) === 0 ? size - 1 - step : step;
      if (!fixed[y][x] && i < all.length * 8) { dark[y][x] = ((all[i >>> 3] >>> (7 - (i & 7))) & 1) === 1; i++; }
    }
  }
  const MASKS = [(x, y) => (x + y) % 2, (x, y) => y % 2, (x) => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2,
    (x, y) => ((x * y) % 2) + ((x * y) % 3), (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2];
  const flip = (m) => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fixed[y][x] && MASKS[m](x, y) === 0) dark[y][x] = !dark[y][x]; };
  // Of the eight masks, the one with the fewest long runs, solid squares and uneven dark: any of them scans, this one scans best.
  const penalty = () => {
    let p = 0, on = 0;
    for (let a = 0; a < size; a++) for (const line of [(i) => dark[a][i], (i) => dark[i][a]]) {
      let run = 1;
      for (let i = 1; i <= size; i++) if (i < size && line(i) === line(i - 1)) run++; else { if (run >= 5) p += run - 2; run = 1; }
    }
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      on += dark[y][x];
      if (x && y && dark[y][x] === dark[y - 1][x] && dark[y][x] === dark[y][x - 1] && dark[y][x] === dark[y - 1][x - 1]) p += 3;
    }
    return p + Math.floor(Math.abs(on * 20 - size * size * 10) / (size * size)) * 10;
  };
  let best = 0, least = Infinity;
  for (let m = 0; m < 8; m++) { flip(m); format(m); const p = penalty(); if (p < least) [best, least] = [m, p]; flip(m); }
  flip(best);
  format(best);
  return dark;
}
function qrSvg(text) {
  const grid = qrGrid(text), side = grid.length + 8;
  const path = grid.flatMap((row, y) => row.map((on, x) => (on ? `M${x + 4} ${y + 4}h1v1h-1z` : ""))).join("");
  return `<svg viewBox="0 0 ${side} ${side}" role="img" shape-rendering="crispEdges"><rect width="${side}" height="${side}" fill="#fff"/><path d="${path}" fill="#000"/></svg>`;
}
if (typeof module !== "undefined") module.exports = { qrGrid, qrSvg };
