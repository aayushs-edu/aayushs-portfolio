// The Games section's backgrounds: dark scenes in pixel art, one small image each
// (`nebula` is the one shown; the other space scenes, `canopy`, a night forest
// from above, and `pines`, rows of pines at night, are kept to switch to), a pixel per 4 CSS px, rendered here
// once so the page shows a plain background (no canvas, so no GPU layers
// under the content; see CLAUDE.md, GPU layers).
//
// Writes public/showcase/games/bg-<name>.<hash>.webp and
// src/components/showcase/games/backgrounds.generated.json. Run with
// `npm run games:backgrounds`.

import { createHash } from "node:crypto";
import { readdirSync, rmSync, writeFileSync } from "node:fs";
import sharp from "sharp";

const W = 768;
const H = 360;
const OUT_DIR = "public/showcase/games";
const JSON_OUT = "src/components/showcase/games/backgrounds.generated.json";
/** On a 1440-wide window the middle 360 map pixels show (the image is centred): keep the features there. */
const MID = W / 2;

// ---- helpers ---------------------------------------------------------------------------

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
function hash2(x, y, seed = 0) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const smooth = (t) => t * t * (3 - 2 * t);
function noise1(x, seed, octaves = 4) {
  let sum = 0;
  let amp = 1;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    const i = Math.floor(x);
    const f = smooth(x - i);
    sum += amp * (hash2(i, o, seed) * (1 - f) + hash2(i + 1, o, seed) * f);
    norm += amp;
    amp *= 0.5;
    x *= 2;
  }
  return sum / norm;
}
function noise2(x, y, seed, octaves = 4) {
  let sum = 0;
  let amp = 1;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    const i = Math.floor(x);
    const j = Math.floor(y);
    const fx = smooth(x - i);
    const fy = smooth(y - j);
    const s = seed + o * 101;
    const top = hash2(i, j, s) * (1 - fx) + hash2(i + 1, j, s) * fx;
    const bottom = hash2(i, j + 1, s) * (1 - fx) + hash2(i + 1, j + 1, s) * fx;
    sum += amp * (top * (1 - fy) + bottom * fy);
    norm += amp;
    amp *= 0.5;
    x *= 2;
    y *= 2;
  }
  return sum / norm;
}
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const bayer = (x, y) => BAYER[(y & 3) * 4 + (x & 3)];

function canvas() {
  const px = Buffer.alloc(W * H * 3);
  const put = (x, y, c) => {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = (y * W + x) * 3;
    px[i] = c[0];
    px[i + 1] = c[1];
    px[i + 2] = c[2];
  };
  const get = (x, y) => {
    const i = (y * W + x) * 3;
    return [px[i], px[i + 1], px[i + 2]];
  };
  /** Flat bands from top to bottom, dithered where one meets the next. */
  const bands = (colors, top = 0, bottom = H) => {
    const cs = colors.map(hex);
    for (let y = top; y < bottom; y++) {
      const at = ((y - top) / (bottom - top)) * (cs.length - 1);
      const i = Math.floor(at);
      for (let x = 0; x < W; x++) put(x, y, cs[Math.min(at - i > bayer(x, y) ? i + 1 : i, cs.length - 1)]);
    }
  };
  return { px, put, get, bands };
}

// ---- night canopy: a forest from above, at night ------------------------------------

function canopy() {
  const { px, put, get } = canvas();
  const FLOOR = [hex("#060a08"), hex("#08100b")];
  const GLADE = [hex("#0a130d"), hex("#0d1810")];
  const WATER = [hex("#060d16"), hex("#08121e"), hex("#0c1a2a")];
  const CROWNS = [
    ["#0b1812", "#13281c", "#050c08"],
    ["#0c1a16", "#14291f", "#050d0a"],
    ["#0a1510", "#112418", "#040a07"],
    ["#0b1618", "#122427", "#050b0c"],
  ].map((c) => c.map(hex));
  const glade = (x, y) => noise2(x * 0.018, y * 0.018, 11, 4) > 0.64;

  // A stream winding across, from the left edge to the right.
  const streamY = (x) => H * 0.62 + (noise1(x * 0.008, 5, 3) - 0.5) * H * 0.7;
  const streamW = (x) => 3 + noise1(x * 0.03, 6, 2) * 4;
  const inStream = (x, y) => Math.abs(y - streamY(x)) < streamW(x);

  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const g = glade(x, y);
      const tone = noise2(x * 0.08, y * 0.08, 3, 2) + (bayer(x, y) - 0.5) * 0.2 > 0.5 ? 1 : 0;
      put(x, y, g ? GLADE[tone] : FLOOR[tone]);
      if (inStream(x, y)) {
        const edge = streamW(x) - Math.abs(y - streamY(x));
        put(x, y, edge < 1.2 ? WATER[1] : (x * 3 + y * 7) % 23 === 0 ? WATER[2] : WATER[0]);
      }
    }

  // Crowns on a jittered grid, drawn top to bottom so the nearer ones overlap; none in glades or the stream.
  const CELL = 8;
  const trees = [];
  for (let cy = -1; cy <= H / CELL + 1; cy++)
    for (let cx = -1; cx <= W / CELL + 1; cx++) {
      const x = cx * CELL + hash2(cx, cy, 1) * CELL;
      const y = cy * CELL + hash2(cx, cy, 2) * CELL;
      if (glade(x, y) || Math.abs(y - streamY(x)) < streamW(x) + 3) continue;
      trees.push({ x, y, r: 4 + hash2(cx, cy, 3) * 5, kind: Math.floor(hash2(cx, cy, 4) * CROWNS.length), seed: cx * 131 + cy });
    }
  trees.sort((a, b) => a.y - b.y);
  for (const t of trees) {
    const [base, lit, dark] = CROWNS[t.kind];
    const r = Math.round(t.r);
    // Its shadow on the ground, down and to the right.
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) if (dx * dx + dy * dy <= r * r) put(t.x + dx + 2, t.y + dy + 2, mix(get(Math.min(W - 1, Math.max(0, Math.round(t.x + dx + 2))), Math.min(H - 1, Math.max(0, Math.round(t.y + dy + 2)))), [0, 0, 0], 0.45));
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        const d = dx * dx + dy * dy;
        // A lumpy edge: clumps of leaves.
        if (d > r * r - (hash2(Math.round(t.x + dx), Math.round(t.y + dy), t.seed) < 0.3 ? r : 0)) continue;
        const light = -(dx + dy) / (r * 1.4) + (hash2(Math.round(t.x + dx), Math.round(t.y + dy), 9) - 0.5) * 0.5;
        put(t.x + dx, t.y + dy, d > (r - 1) * (r - 1) && dx + dy > 0 ? dark : light > 0.35 + bayer(Math.round(t.x + dx), Math.round(t.y + dy)) * 0.3 ? lit : light < -0.55 ? dark : base);
      }
  }
  return px;
}

// ---- pine ridge: rows of pines into the mist, at night --------------------------------

function pines() {
  const { px, put, bands } = canvas();
  bands(["#03050a", "#04070d", "#060a12", "#090e19", "#0d1321", "#121a2b"], 0, Math.round(H * 0.42));
  bands(["#121a2b", "#121a2b"], Math.round(H * 0.42), H);

  // Stars, sparse and dim; a small moon.
  for (let i = 0; i < 260; i++) {
    const x = Math.floor(hash2(i, 1, 21) * W);
    const y = Math.floor(hash2(i, 2, 21) * H * 0.38);
    put(x, y, hash2(i, 3, 21) > 0.85 ? hex("#3a4258") : hex("#1d2333"));
  }
  // In the empty sky between the line under the title and the cartridges, on a wide window.
  const moon = { x: MID - 40, y: 82, r: 7 };
  for (let dy = -moon.r - 3; dy <= moon.r + 3; dy++)
    for (let dx = -moon.r - 3; dx <= moon.r + 3; dx++) {
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d <= moon.r) put(moon.x + dx, moon.y + dy, d > moon.r - 1.2 ? hex("#5b6070") : (dx + 2) * (dx + 2) + (dy - 1) * (dy - 1) < 6 ? hex("#555a69") : hex("#6b7080"));
      else if (d <= moon.r + 3 && bayer(moon.x + dx, moon.y + dy) < 0.35 * (1 - (d - moon.r) / 3)) put(moon.x + dx, moon.y + dy, hex("#141b2b"));
    }

  // Far mountains.
  const far = hex("#0f1727");
  for (let x = 0; x < W; x++) {
    const top = Math.round(H * 0.38 - noise1(x * 0.006, 31, 5) * H * 0.16);
    for (let y = top; y < H; y++) put(x, y, far);
  }

  // Rows of pines, far to near: each lower, taller and darker (further off is lighter and bluer, as at night).
  const ROWS = [
    { base: 0.44, tall: [18, 34], color: "#0c1322" },
    { base: 0.57, tall: [26, 50], color: "#09101c" },
    { base: 0.72, tall: [38, 72], color: "#060b13" },
    { base: 0.9, tall: [56, 110], color: "#03060a" },
  ];
  ROWS.forEach((row, ri) => {
    const color = hex(row.color);
    const ground = (x) => Math.round(H * row.base + (noise1(x * 0.01, 40 + ri, 3) - 0.5) * 14);
    const top = new Float32Array(W).map((_, x) => ground(x));
    for (let x = -10; x < W + 10; ) {
      const tall = row.tall[0] + hash2(x, ri, 50) * (row.tall[1] - row.tall[0]);
      const half = Math.max(4, Math.round(tall * 0.26));
      // Boughs: the outline widens in tiers down the tree, each tier a sawtooth.
      const tiers = Math.max(3, Math.round(tall / 9));
      for (let dx = -half; dx <= half; dx++) {
        const i = x + dx;
        if (i < 0 || i >= W) continue;
        const out = Math.abs(dx) / (half + 1);
        // How far down the tree this column first reaches, stepping out per tier.
        const tierAt = Math.min(tiers - 1, Math.floor(out * tiers));
        const lift = Math.round(tall * (1 - (tierAt + 1) / (tiers + 0.6)) - (out * tiers - tierAt) * 3);
        top[i] = Math.min(top[i], ground(i) - Math.max(0, lift));
      }
      // The trunk's tip.
      if (x >= 0 && x < W) top[x] = Math.min(top[x], ground(x) - Math.round(tall));
      x += half + 2 + Math.floor(hash2(x, ri, 51) * half);
    }
    for (let x = 0; x < W; x++) for (let y = Math.round(top[x]); y < H; y++) put(x, y, color);
  });
  return px;
}

// ---- space: shared ----------------------------------------------------------------------
//
// On a 1440-wide window the section shows map x MID-180…MID+180 and rows 0…336; the title and
// its line take the top left (rows 24…61), the cartridges and the manual start at row 68 and
// 80, so the open sky is the top right (x MID…MID+180, rows 10…80; the top fade dims it a little)
// and, on wider windows, the sides.

const SPACE = ["#030409", "#04060b", "#05070d"];

/** Stars: mostly faint, a few brighter, the brightest with a cross. `weight(x, y)` (0–1) thins them where it's low. */
function starfield(put, { seed, count, weight = () => 1 }) {
  const faint = hex("#141927");
  const mid = hex("#20263a");
  const bright = hex("#3a4259");
  const glint = hex("#7d8499");
  const arm = hex("#262c3e");
  for (let i = 0; i < count; i++) {
    const x = Math.floor(hash2(i, 1, seed) * W);
    const y = Math.floor(hash2(i, 2, seed) * H);
    if (hash2(i, 4, seed) > weight(x, y)) continue;
    const r = hash2(i, 3, seed);
    if (r > 0.992) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) put(x + dx, y + dy, arm);
      put(x, y, glint);
    } else put(x, y, r > 0.9 ? bright : r > 0.55 ? mid : faint);
  }
}

/** A ramp of colours picked by a level (0–1), dithered between neighbours so it stays hard-edged pixel art. */
const ramp = (colors) => {
  const cs = colors.map(hex);
  return (v, x, y) => {
    const at = Math.max(0, Math.min(1, v)) * (cs.length - 1);
    const i = Math.floor(at);
    return cs[Math.min(at - i > bayer(x, y) ? i + 1 : i, cs.length - 1)];
  };
};
const clamp01 = (v) => Math.max(0, Math.min(1, v));

// ---- nebula: dust clouds in indigo and teal, with dark lanes through them ---------------

function nebula() {
  const { px, put, bands } = canvas();
  bands(SPACE);
  const violet = ramp(["#05070d", "#080a17", "#0c0d21", "#12112c", "#191537", "#211a42"]);
  const teal = ramp(["#05070d", "#060d15", "#08131d", "#0b1a25", "#0f222e"]);
  // The clouds lie along a ribbon from the lower left to the top right (over the open sky there).
  const ribbon = (x) => H * 0.3 - (x - MID) * 0.42 + (noise1(x * 0.005, 81, 3) - 0.5) * H * 0.35;
  const density = new Float32Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const wx = noise2(x * 0.008, y * 0.008, 71, 3) * 1.8;
      const wy = noise2(x * 0.008 + 5, y * 0.008, 72, 3) * 1.8;
      const v = noise2(x * 0.007 + wx, y * 0.011 + wy, 73, 5);
      const near = Math.exp(-(((y - ribbon(x)) / (H * 0.3)) ** 2));
      // Dark lanes of dust across the glow.
      const lane = clamp01((noise2(x * 0.02 + wx, y * 0.03, 74, 4) - 0.55) * 5);
      const d = clamp01((v - 0.4) / 0.24) * near * (1 - lane * 0.85);
      density[y * W + x] = d;
      // A second, teal cloud off the ribbon's lower side.
      const t = clamp01((noise2(x * 0.009 + wy, y * 0.009 + wx, 75, 4) - 0.47) / 0.2) * Math.exp(-(((y - ribbon(x) - H * 0.28) / (H * 0.22)) ** 2));
      put(x, y, d >= t * 0.8 ? violet(d, x, y) : teal(t, x, y));
    }
  // More stars inside the clouds, as in a nursery; a few young bright ones.
  starfield(put, { seed: 76, count: 1400, weight: (x, y) => 0.35 + density[y * W + x] * 0.9 });
  return px;
}

// ---- ringed: a ringed planet in the open sky, a small moon across the way ----------------

function ringed() {
  const { px, put, bands } = canvas();
  bands(SPACE);
  starfield(put, { seed: 61, count: 900 });

  const P = { x: MID + 112, y: 52, r: 21 };
  const tilt = -0.32;
  const [ca, sa] = [Math.cos(tilt), Math.sin(tilt)];
  /** A point in the rings' plane: along them (u) and across, flattened back to a circle (w). */
  const ringAt = (dx, dy) => {
    const u = dx * ca + dy * sa;
    const v = -dx * sa + dy * ca;
    return { s: Math.hypot(u, v / 0.3), front: v > 0 };
  };
  const RINGS = [
    [1.32, 1.6, "#211e24"],
    [1.6, 1.68, null], // the gap
    [1.68, 2.05, "#2c2829"],
    [2.05, 2.2, "#1d1b21"],
  ];
  const ringColor = (s) => {
    const band = RINGS.find(([a, b]) => s >= a * P.r && s < b * P.r);
    return band && band[2] ? hex(band[2]) : null;
  };
  const BANDS = ["#2f2a2a", "#28242a", "#363029", "#2a2628", "#322c2a", "#242127"].map(hex);
  const night = hex("#08090e");
  const R = Math.ceil(P.r * 2.3);
  const inPlanet = (dx, dy) => dx * dx + dy * dy <= P.r * P.r;
  // Behind the planet: the rings' far half.
  for (let dy = -R; dy <= R; dy++)
    for (let dx = -R; dx <= R; dx++) {
      const { s, front } = ringAt(dx, dy);
      const c = ringColor(s);
      if (c && !front) put(P.x + dx, P.y + dy, c);
    }
  // The planet: banded, lit from the upper left, its night side dithered off.
  for (let dy = -P.r; dy <= P.r; dy++)
    for (let dx = -P.r; dx <= P.r; dx++) {
      if (!inPlanet(dx, dy)) continue;
      const nz = Math.sqrt(Math.max(0, 1 - (dx * dx + dy * dy) / (P.r * P.r)));
      const lit = (-dx * 0.55 - dy * 0.45) / P.r + nz * 0.7;
      const lat = dy + Math.sin(dx * 0.3) * 0.8 + (noise1((dy + 40) * 0.35, 62, 2) - 0.5) * 3;
      const band = BANDS[Math.abs(Math.floor(lat / 4)) % BANDS.length];
      const x = P.x + dx;
      const y = P.y + dy;
      put(x, y, lit < 0.12 + bayer(x, y) * 0.3 ? night : lit < 0.5 ? mix(band, night, 0.45) : band);
    }
  // In front: the rings' near half, and the planet's shadow across the rings behind it (down and right).
  for (let dy = -R; dy <= R; dy++)
    for (let dx = -R; dx <= R; dx++) {
      const { s, front } = ringAt(dx, dy);
      const c = ringColor(s);
      if (c && front) put(P.x + dx, P.y + dy, c);
      if (c && !front && !inPlanet(dx, dy) && inPlanet(dx - 7, dy - 5)) put(P.x + dx, P.y + dy, mix(c, night, 0.7));
    }

  // A small grey moon between the title's line and the cartridges, lit from the same side.
  const M = { x: MID - 70, y: 76, r: 3.5 };
  for (let dy = -4; dy <= 4; dy++)
    for (let dx = -4; dx <= 4; dx++) {
      if (dx * dx + dy * dy > M.r * M.r) continue;
      const lit = Math.hypot(dx + 1.6, dy + 1.6) < M.r;
      put(M.x + dx, M.y + dy, !lit ? night : dx + dy < -2 ? hex("#3a3c48") : hex("#2a2b35"));
    }
  return px;
}

// ---- asteroids: a belt of tumbling rocks across the sky ---------------------------------

function asteroids() {
  const { px, put, bands } = canvas();
  bands(SPACE);
  starfield(put, { seed: 41, count: 700 });
  // The belt runs from the top right down to the lower left.
  const belt = (x) => H * 0.4 - (x - MID) * 0.24;
  const dust = ramp(["#05070d", "#07090f", "#0a0c13"]);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const near = Math.exp(-(((y - belt(x)) / (H * 0.16)) ** 2));
      const v = near * clamp01((noise2(x * 0.02, y * 0.05, 42, 4) - 0.35) * 2.2);
      if (v > 0.05) put(x, y, dust(v, x, y));
    }

  const SHADES = ["#07080c", "#101119", "#191a23", "#24242e", "#30303b"].map(hex);
  const rocks = [];
  for (let i = 0; i < 480; i++) {
    const x = hash2(i, 1, 43) * W;
    const spread = (hash2(i, 2, 43) + hash2(i, 3, 43) + hash2(i, 4, 43) - 1.5) * H * 0.4;
    const y = belt(x) + spread;
    const k = hash2(i, 5, 43);
    // Mostly grit, some stones, a few boulders.
    const r = k < 0.86 ? 0.6 + k * 1.4 : k < 0.975 ? 2.2 + (k - 0.86) * 26 : 6 + (k - 0.975) * 160;
    rocks.push({ x, y, r, seed: i });
  }
  // Two big ones by the open sky and the left edge.
  rocks.push({ x: MID + 128, y: 44, r: 15, seed: 900 }, { x: MID - 162, y: 112, r: 11, seed: 901 }, { x: MID + 210, y: 150, r: 13, seed: 902 });
  rocks.sort((a, b) => a.r - b.r);
  for (const rock of rocks) {
    if (rock.r < 1.2) {
      put(rock.x, rock.y, SHADES[1 + Math.floor(hash2(rock.seed, 7, 44) * 2)]);
      continue;
    }
    const R = Math.ceil(rock.r * 1.3);
    for (let dy = -R; dy <= R; dy++)
      for (let dx = -R; dx <= R; dx++) {
        const a = Math.atan2(dy, dx);
        const edge = rock.r * (0.6 + 0.6 * noise1((a + Math.PI) * 1.1, rock.seed, 2));
        const d = Math.hypot(dx, dy);
        if (d > edge) continue;
        const x = Math.round(rock.x + dx);
        const y = Math.round(rock.y + dy);
        // Lit from the upper left; lumpy; a dark rim on the far side.
        let lit = (-dx - dy) / (rock.r * 1.4) + 0.35 + (noise2(x * 0.4, y * 0.4, rock.seed, 2) - 0.5) * 0.6;
        if (d > edge - 1 && dx + dy > 0) lit = -1;
        // Pits on the big ones.
        if (rock.r > 6 && hash2(Math.floor(x / 3), Math.floor(y / 3), rock.seed) > 0.86 && d < edge - 2) lit -= 0.5;
        put(x, y, SHADES[Math.max(0, Math.min(SHADES.length - 1, Math.floor((lit + 0.6) * 2.4 + bayer(x, y) * 0.8)))]);
      }
  }
  return px;
}

// ---- milky way: the galaxy's band across the sky, dark rifts in it, a far spiral --------

function milkyway() {
  const { px, put, bands } = canvas();
  bands(SPACE);
  // The band climbs from the lower left to the top right, through the open sky.
  const centre = (x) => H * 0.4 - (x - MID) * 0.5 + (noise1(x * 0.004, 51, 2) - 0.5) * 40;
  const glow = ramp(["#04060b", "#070911", "#0a0d17", "#0e111d", "#121624"]);
  const band = new Float32Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      // Across the band (perpendicular distance, as it slopes).
      const d = (y - centre(x)) / Math.hypot(1, 0.5);
      const v = Math.exp(-((d / 52) ** 2)) * (0.55 + noise2(x * 0.012, y * 0.012, 52, 5) * 0.8);
      // The great rift: a dark winding lane down its middle, and smaller ones.
      const rift = clamp01((noise2(x * 0.018, y * 0.04, 53, 4) - 0.5) * 4) * Math.exp(-(((d - 6 + (noise1(x * 0.01, 54, 3) - 0.5) * 30) / 16) ** 2));
      const b = clamp01(v * (1 - rift * 0.9));
      band[y * W + x] = b;
      put(x, y, glow(b * 0.95, x, y));
    }
  // Thick with stars in the band, sparse outside it.
  starfield(put, { seed: 55, count: 4200, weight: (x, y) => 0.12 + band[y * W + x] * 0.85 });

  // A far spiral galaxy, small and tilted, between the title's line and the cartridges.
  const G = { x: MID - 64, y: 74 };
  const core = hex("#2c3040");
  const arm = hex("#171a26");
  const armBright = hex("#20232f");
  for (let i = 0; i < 900; i++) {
    const t = (i / 900) * 3.2;
    for (const side of [0, Math.PI]) {
      const r = 1.2 + t * 3.1;
      const a = t * 1.9 + side + (hash2(i, side ? 1 : 2, 56) - 0.5) * 0.5;
      const ox = Math.cos(a) * r;
      const oy = Math.sin(a) * r * 0.45;
      const x = G.x + ox * 0.94 - oy * 0.34;
      const y = G.y + ox * 0.34 + oy * 0.94;
      put(x, y, t < 1.1 ? armBright : arm);
    }
  }
  for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1], [1, 1]]) put(G.x + dx, G.y + dy, core);
  put(G.x, G.y, hex("#4a4e60"));
  return px;
}

// ---- craters: the moon's surface from above, low sun from the upper left ----------------

function craters() {
  const { px, put, get } = canvas();
  const HIGH = [hex("#0e0f14"), hex("#111218")];
  const MARE = [hex("#08090d"), hex("#0a0b10")];
  const mare = (x, y) => noise2(x * 0.007, y * 0.009, 31, 4) < 0.42;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const tone = noise2(x * 0.09, y * 0.09, 32, 2) + (bayer(x, y) - 0.5) * 0.25 > 0.5 ? 1 : 0;
      put(x, y, mare(x, y) ? MARE[tone] : HIGH[tone]);
    }

  const list = [];
  for (let i = 0; i < 420; i++) {
    const k = hash2(i, 3, 33);
    // Few big, many small (a power law), as on the moon.
    const r = 1 + 3.5 * k ** 4 + 14 * k ** 30;
    list.push({ x: hash2(i, 1, 33) * W, y: hash2(i, 2, 33) * H, r });
  }
  // A big one in the open sky at the top right, and one by each edge.
  list.push({ x: MID + 118, y: 50, r: 22 }, { x: MID - 172, y: 150, r: 15 }, { x: MID + 206, y: 210, r: 18 });
  list.sort((a, b) => b.r - a.r);
  const shadow = hex("#06070a");
  const lit = hex("#191b22");
  for (const c of list) {
    const R = Math.ceil(c.r * (c.r > 8 ? 1.9 : 1.25));
    // The sun is low at the upper left: inside the bowl, the wall on its side is in shadow (a
    // crescent) and the far wall catches the light (a thinner one); outside, the rim's sunny side is lit.
    const sh = c.r * 0.32;
    const li = c.r * 0.16;
    for (let dy = -R; dy <= R; dy++)
      for (let dx = -R; dx <= R; dx++) {
        const x = Math.round(c.x + dx);
        const y = Math.round(c.y + dy);
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const d = Math.hypot(dx, dy) / c.r;
        if (d < 1) {
          if (Math.hypot(dx + sh, dy + sh) > c.r) put(x, y, shadow);
          else if (Math.hypot(dx - li, dy - li) > c.r && c.r > 1.5) put(x, y, lit);
          else put(x, y, mix(get(x, y), shadow, 0.3));
        } else if (d < 1 + 1.2 / c.r && dx + dy < 0 && c.r > 2.5) {
          put(x, y, mix(get(x, y), lit, 0.5));
        } else if (c.r > 8 && d < 1.9 && hash2(x, y, 34) < 0.14 * (1.9 - d)) {
          // Ejecta: a scatter of brighter specks round the big ones.
          put(x, y, mix(get(x, y), lit, 0.45));
        }
      }
  }
  return px;
}

// ---- write ------------------------------------------------------------------------------

const SCENES = { canopy, pines, nebula, ringed, asteroids, milkyway, craters };
const out = {};
for (const f of readdirSync(OUT_DIR)) if (/^bg-.*\.webp$/.test(f)) rmSync(`${OUT_DIR}/${f}`);
for (const [name, draw] of Object.entries(SCENES)) {
  const webp = await sharp(draw(), { raw: { width: W, height: H, channels: 3 } })
    .webp({ lossless: true, effort: 6 })
    .toBuffer();
  const file = `bg-${name}.${createHash("sha256").update(webp).digest("hex").slice(0, 8)}.webp`;
  writeFileSync(`${OUT_DIR}/${file}`, webp);
  out[name] = { src: `/showcase/games/${file}`, width: W, height: H, pixel: 4 };
  console.log(`${name}: ${file} (${(webp.length / 1024).toFixed(0)} KB)`);
}
writeFileSync(JSON_OUT, JSON.stringify(out, null, 2) + "\n");
