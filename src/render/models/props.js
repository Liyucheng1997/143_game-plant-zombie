import * as THREE from "three";
import { S, sdf, join, sphere, cone, torus, tube, petal, rock, crystal, gear, box } from "../geo.js";
import { fbm2, makeRng } from "../../sim/hex.js";

// Per-biome looks. ground: low/high terrace colours, cliff strata, foliage, accents.
export const BIOME_LOOK = {
  moss: {
    ground: [0x35682f, 0x6f9c3e], dry: 0xb0a052, cliff: [0x6b5644, 0x93785a, 0x51453c], blade: [0x35682f, 0x9cc252], leaf: [0x24603a, 0x7dbb50],
    flower: [0xffffff, 0xffd75e, 0xff9ac0], water: [0x2b9fb0, 0x9ff0e0], trunk: 0x6d4c35, heart: [0xffb26b, 0xffe9a8],
    day: { top: 0x3c8fd6, mid: 0x9fd6ee, low: 0xffeccb, sun: 0xffefcf, fog: 0xc4e2ea }, night: { top: 0x080d2b, mid: 0x1b2d66, low: 0x3f5f9c, fog: 0x1c2f5e, aurora: 0x4affb0 },
  },
  tide: {
    ground: [0x2c7360, 0x7fb67c], dry: 0xe0c890, cliff: [0xb79f7c, 0xdcc79c, 0x7b8f8a], blade: [0x2c7360, 0xa2d498], leaf: [0x1a7068, 0x7cd0a4],
    flower: [0xffffff, 0x9ae0ff, 0xffb49a], water: [0x1a8fc4, 0xa8f8ff], trunk: 0x8a6b50, heart: [0x7fdcff, 0xe0ffff],
    day: { top: 0x2f86d8, mid: 0x9be6ee, low: 0xfff3dc, sun: 0xfff6e0, fog: 0xc6eef0 }, night: { top: 0x04122c, mid: 0x0f3b63, low: 0x2f8090, fog: 0x103552, aurora: 0x3fd8ff },
  },
  frost: {
    ground: [0xb9d3e6, 0xf6fbff], dry: 0xdfe9f2, cliff: [0x5c6f8c, 0x8ea6c0, 0x46546e], blade: [0x8fb4cc, 0xf4fdff], leaf: [0x2f6a78, 0xcfeaf4],
    flower: [0xbfe0ff, 0xffffff, 0xd2b8ff], water: [0x4aa8d8, 0xe0fbff], trunk: 0x5a5562, heart: [0x9fb8ff, 0xf0f4ff],
    day: { top: 0x5a8fd0, mid: 0xc4def2, low: 0xffe6e0, sun: 0xfff2e8, fog: 0xdde9f4 }, night: { top: 0x070a26, mid: 0x23306e, low: 0x5a6fb4, fog: 0x263468, aurora: 0x8a6aff },
  },
  ember: {
    ground: [0x8a5a34, 0xc98a3e], dry: 0xe2b45a, cliff: [0x4a322e, 0x75493a, 0x33262a], blade: [0x9a4a22, 0xffb648], leaf: [0xb8361f, 0xffa53a],
    flower: [0xffe08a, 0xff7a4a, 0xffffff], water: [0xc2521c, 0xffc05a], trunk: 0x4a3028, heart: [0xff8a4a, 0xffe08a],
    day: { top: 0x8a6fae, mid: 0xf2b48a, low: 0xffe2a8, sun: 0xffdca0, fog: 0xf0c49a }, night: { top: 0x150820, mid: 0x4a1c3c, low: 0x9c4a3a, fog: 0x3c1c30, aurora: 0xff6a5a },
  },
  star: {
    ground: [0x4a4a8a, 0x8a7cc8], dry: 0xc8a8e8, cliff: [0x2c2a4c, 0x4c4678, 0x1f1c38], blade: [0x5a4ab0, 0xd8b8ff], leaf: [0x6a3fb8, 0xff9ae0],
    flower: [0xffffff, 0x9affea, 0xffd0ff], water: [0x3a4ad8, 0xb0c8ff], trunk: 0x3c3458, heart: [0xd0a0ff, 0xfff0ff],
    day: { top: 0x4a4ab8, mid: 0xc09ae0, low: 0xffd8e8, sun: 0xffe8f4, fog: 0xc8b0e4 }, night: { top: 0x05041c, mid: 0x241a5c, low: 0x6a4aae, fog: 0x231a54, aurora: 0xff7aea },
  },
};

export function buildTree(look, seed) {
  const rng = makeRng(seed);
  const lean = rng.range(-0.12, 0.12);
  const h = rng.range(0.75, 1.05);
  const trunk = tube([[0, -0.05, 0], [lean, h * 0.4, 0.03], [lean * 0.4, h * 0.8, -0.03], [lean * 1.4, h * 1.15, 0]], [0.13, 0.05], { seg: 12, sides: 8 }).rough(0.02, 7).grad(look.trunk, new THREE.Color(look.trunk).multiplyScalar(1.5), 0, h);
  const pine = seed % 3 === 0;
  const crowns = [];
  if (pine)
    for (let i = 0; i < 4; i++) crowns.push(cone(0.58 - i * 0.115, 0.54, 26).warp((p) => { const a = Math.atan2(p.z, p.x); const k = 1 - Math.max(0, p.y + 0.27) * 0.6; const w = 1 + 0.17 * Math.sin(a * 9 + i) * k; p.x *= w; p.z *= w; p.y -= 0.06 * Math.sin(a * 9 + i) * k; }).rough(0.03, 5, i).grad(look.leaf[0], look.leaf[1], -0.25, 0.2).move(lean * i * 0.3, h * 0.55 + i * 0.29, 0));
  else {
    const prims = [];
    for (let i = 0; i < 6; i++) {
      const a = i * 1.1 + rng() * 0.5;
      const r = i ? 0.27 : 0;
      prims.push(S.ball(lean + Math.cos(a) * r, h * 1.12 + (i % 3) * 0.17 - 0.05, Math.sin(a) * r, 0.25 + rng() * 0.09));
    }
    const y0 = h * 0.85;
    crowns.push(sdf(prims, { res: 22, k: 0.1, bump: 0.16, bumpFreq: 8 }).grad(look.leaf[0], look.leaf[1], y0, y0 + 0.8, 0.14));
  }
  return join(trunk, crowns, [0, 1, 2].map((i) => petal({ len: 0.22, wide: 0.05, curl: 0.8, nv: 5, nu: 2 }).grad(look.blade[0], look.blade[1], 0, 0.2).rot(-0.7, i * 2.1, 0).move(0, 0, 0))).mat(0, 0, 0.8);
}
export function buildRock(look, seed) {
  const base = new THREE.Color(look.cliff[1]);
  const top = new THREE.Color(look.ground[1]);
  const paint = (s) => s.paint((p, n, c) => c.copy(base).multiplyScalar(0.8 + 0.4 * fbm2(p.x * 4 + 9, p.y * 4 + 9, seed)).lerp(top, n.y > 0.72 ? 0.65 : 0)).mat(0, 0, 0.92);
  return join(
    paint(rock(0.5, seed, 2).scale(1.05, 1.15, 0.9)).move(0, 0.32, 0),
    paint(rock(0.28, seed + 1, 1)).move(0.5, 0.12, 0.24),
    paint(rock(0.22, seed + 2, 1)).move(-0.42, 0.1, 0.32),
    seed % 2 ? [0, 1, 2].map((i) => crystal(0.07, 0.42 - i * 0.09, 5).paint(look.heart[1]).glow(0.7, 0.15).rot(0.25 * i, 0, 0.35 - i * 0.4).move(-0.2 + i * 0.17, 0.5, 0.26)) : null,
  );
}

// The Heart Tree: braided trunk around a glowing hollow, cloud-shaped crown.
export function buildHeartTree(look) {
  const wood = new THREE.Color(look.trunk).lerp(new THREE.Color(0xe8dcc8), 0.35);
  const strands = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const p = (r, y, t) => [Math.cos(a + t) * r, y, Math.sin(a + t) * r];
    strands.push(tube([p(1.05, -0.12, -0.25), p(0.62, 0.12, 0), p(0.4, 0.6, 0.5), p(0.46, 1.15, 1.0), p(0.26, 1.75, 1.6), p(0.42, 2.35, 2.1), p(0.9, 2.85, 2.35)], (t) => 0.2 * (1 - t * 0.72) + 0.02, { seg: 34, sides: 9 }).rough(0.03, 6, i));
  }
  const bark = join(strands).paint((p, n, c) => c.copy(wood).multiplyScalar(0.62 + 0.3 * fbm2(p.x * 8 + 20, p.y * 3 + 20, 3) + 0.2 * Math.max(0, n.y))).mat(0, 0, 0.82);
  const runes = join([0, 1, 2, 3, 4, 5].map((i) => { const a = (i / 6) * Math.PI * 2; return tube([[Math.cos(a) * 0.92, 0.1, Math.sin(a) * 0.92], [Math.cos(a) * 1.3, 0.03, Math.sin(a) * 1.3]], 0.02, { seg: 4, sides: 5 }).paint(look.heart[1]).glow(1.6); }));
  const heart = join(sphere(0.24, 20).paint(look.heart[1]).glow(2.4), crystal(0.2, 0.62, 6).paint(look.heart[0]).glow(1.4).move(0, -0.3, 0));
  const blobs = [[0, 3.25, 0, 0.85], [0.85, 2.95, 0.25, 0.62], [-0.8, 3.0, 0.35, 0.6], [0.25, 2.95, -0.85, 0.6], [-0.35, 3.05, 0.85, 0.52], [-0.6, 3.0, -0.6, 0.5], [0.72, 3.05, 0.85, 0.42], [0.1, 3.85, 0.05, 0.55]];
  const crown = sdf(blobs.map(([x, y, z, r]) => S.ball(x, y, z, r)), { res: 46, k: 0.16, bump: 0.3, bumpFreq: 5, bounds: [[-1.7, 2.2, -1.75], [1.75, 4.6, 1.65]] })
    .grad(new THREE.Color(look.leaf[0]).lerp(new THREE.Color(look.heart[0]), 0.35), new THREE.Color(look.leaf[1]).lerp(new THREE.Color(look.heart[1]), 0.45), 2.4, 4.3, 0.12).mat(0.1, 0, 0.75);
  return { bark, runes, heart, crown, blobs };
}

// Rift: a broken gear standing on the rim, around a swirling hole.
export function buildRift() {
  const iron = (s) => s.paint((p, n, c) => c.set(0x3a3c44).lerp(new THREE.Color(0x8a4526), fbm2(p.x * 5 + 9, p.y * 5 + 9, 2))).metal(0.5, 0.7);
  return join(
    iron(gear(0.95, 16, 0.16, { hole: 0.76, tooth: 0.13, bevel: 0.02 })),
    torus(0.73, 0.03, 40, 6).paint(0xff5a2a).glow(2.2),
    [0, 1, 2, 3, 4, 5].map((i) => iron(box(0.12, 0.2, 0.24, 0.03)).move(0, 0.8, 0).rot(0, 0, i * 1.047 + 0.3)),
    [-1, 1].map((s) => iron(tube([[s * 0.75, -0.5, 0], [s * 1.0, -0.85, 0.1], [s * 1.05, -1.0, 0.3]], [0.1, 0.07], { seg: 8, sides: 7 }))),
  ).move(0, 0.92, 0);
}
export function buildIsleRoot(look, tiles, seed) {
  // Underside: one tapering stalactite per tile, longest near the middle.
  const shapes = [];
  const rng = makeRng(seed);
  const c0 = new THREE.Color(look.cliff[0]);
  const c1 = new THREE.Color(look.cliff[2]);
  const R = Math.max(...tiles.map((t) => Math.hypot(t.x, t.z)));
  for (const t of tiles) {
    const d = Math.hypot(t.x, t.z) / R;
    const len = (1 - d ** 1.7) * 6.5 + 0.9 + rng() * 1.5;
    const s = new THREE.ConeGeometry(1.22, len, 6, 4);
    s.rotateX(Math.PI);
    s.translate(t.x, -len / 2 - 0.78, t.z);
    shapes.push(s);
  }
  return { shapes, c0, c1 };
}
