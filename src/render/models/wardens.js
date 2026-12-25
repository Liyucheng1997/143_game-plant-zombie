import { S, sdf, join, sphere, cyl, cone, torus, lathe, crystal, tube, petal, eyes, rock } from "../geo.js";

// All wardens face +Z and stand on y = 0. Tiles are about 1.7 wide, bodies 1.1–1.8 tall.
// Optional parts named lv2 / evoA / evoB are shown as a warden grows.

const roots = (n, r, c0, c1, thick = 0.055) =>
  tube([[0.12, 0.16, 0], [r * 0.55, 0.1, 0.02], [r * 0.85, 0.02, 0.06], [r, -0.05, 0.02]], [thick, thick * 0.35], { seg: 8, sides: 6 })
    .grad(c0, c1, 0, 0.18)
    .ring(n, 0, (s, i) => s.scale(1, 1, i % 2 ? 1 : -1).scale(0.85 + ((i * 37) % 10) / 34));

const leafRing = (n, opt, c0, c1, y = 0, tilt = 1, r = 0.05) =>
  petal(opt).grad(c0, c1, 0, opt.len * 0.8).rot(tilt, Math.PI / 2, 0).ring(n, r).move(0, y, 0);

const brow = (gap, c, y = 0.09, tilt = 0.35) =>
  join([-1, 1].map((s) => sphere(0.045, 8).scale(1.1, 0.36, 0.5).paint(c).rot(0, 0, -s * tilt).move(s * gap, y, 0)));
const blush = (gap, c = 0xff8d7a) => join([-1, 1].map((s) => sphere(0.036, 8).scale(1.2, 0.7, 0.3).paint(c).mat(0.12, 0, 0.8).move(s * gap, 0, 0)));

// ---- 棘弩: a seed-bodied archer whose arms are one great fern bow ----
function thorn() {
  const body = sdf([
    S.egg(0, 0.42, 0, 0.3, 0.36, 0.28, { c: 0x5c9c3a }),
    S.egg(0, 0.86, 0, 0.27, 0.25, 0.25, { c: 0x8ccb4a }),
    S.egg(0, 0.4, 0.16, 0.19, 0.24, 0.16, { c: 0xe6e7a0 }),
    S.limb([0.13, 0.2, 0.02], [0.2, 0.03, 0.08], 0.1, 0.085, { c: 0x477a2f }),
    S.limb([-0.13, 0.2, 0.02], [-0.2, 0.03, 0.08], 0.1, 0.085, { c: 0x477a2f }),
    S.limb([0, 1.05, -0.02], [-0.06, 1.3, -0.12], 0.08, 0.02, { c: 0x477a2f }),
  ], { res: 38, k: 0.12 });
  const hood = join(
    petal({ len: 0.62, wide: 0.17, curl: 1.1, cup: 0.5 }).grad(0x3f7f35, 0xa8dc58, 0, 0.5).rot(-0.5, 0, 0).ring(5, 0.02, (s, i) => s.rot(0, Math.PI / 2, 0).scale(i === 0 ? 0.01 : 1)).move(0, 1.04, -0.05),
  );
  const face = join(eyes(0.105, 0.052).move(0, 0.89, 0.235), brow(0.11, 0x3b6a28, 1.0, 0.3).move(0, 0, 0.225), blush(0.17).move(0, 0.8, 0.2));
  const scarf = join(torus(0.21, 0.055, 24, 8).rot(Math.PI / 2, 0, 0).paint(0xffb340).move(0, 0.66, 0), petal({ len: 0.42, wide: 0.1, curl: 0.5, wave: 0.2 }).paint(0xf09a2a).rot(-2.2, 0.4, 0).move(0.05, 0.66, -0.2));
  // Bow in the XY plane; arrows leave along +Z.
  const limbPts = (s) => [[0, 0, 0.1], [s * 0.2, s * 0.06 + 0.02, 0.13], [s * 0.5, 0.1, 0.02], [s * 0.72, 0.06, -0.16], [s * 0.82, 0.12, -0.24]];
  const fronds = [-1, 1].map((s) => {
    const t = tube(limbPts(s), [0.052, 0.018], { seg: 18, sides: 8 }).grad(0x7b4d2a, 0x9c6a38, -0.1, 0.15);
    const leaves = [];
    for (let i = 3; i < 15; i++) {
      const p = t.curve.getPointAt(i / 15);
      const size = 0.24 * Math.sin((i / 15) * Math.PI) ** 0.6;
      for (const side of [-1, 1])
        leaves.push(petal({ len: size, wide: 0.045, curl: 0.5, nv: 5, nu: 3 }).grad(0x4d9a35, 0xb9ea62, 0, size).rot(0.2, 0, -s * 0.5).rot(side > 0 ? 0 : Math.PI, 0, 0).move(p.x, p.y, p.z));
    }
    return join(t, leaves);
  });
  const bow = join(fronds, sphere(0.085, 12).scale(1, 0.8, 1).paint(0xd98f35).move(0, 0, 0.1), torus(0.09, 0.02, 16, 6).paint(0x6b3f20).move(0, 0, 0.13));
  const string = join([-1, 1].map((s) => cyl(0.009, 0.009, 0.84, 5).rot(0, 0, Math.PI / 2).rot(0, 0, 0).move(s * 0.41, 0, 0))).paint(0xf4ffc0).glow(0.9);
  const arrow = join(cone(0.05, 0.24, 7).rot(Math.PI / 2, 0, 0).paint(0xffe59a).glow(0.35).move(0, 0, 0.3), cyl(0.018, 0.018, 0.46, 6).rot(Math.PI / 2, 0, 0).paint(0x8d5a2e), [0, 2.1, 4.2].map((a) => petal({ len: 0.14, wide: 0.04, curl: 0, nv: 4, nu: 2 }).paint(0xc6f075).rot(-2, 0, 0).move(0, 0.01, -0.12).rot(0, 0, a)));
  return {
    h: 1.35,
    parts: {
      body: { shape: join(body, hood, scarf, roots(6, 0.42, 0x5a3b22, 0x7b5230)) },
      face: { shape: face, parent: "body" },
      bow: { shape: bow, at: [0, 0.62, 0.3], parent: "body" },
      string: { shape: string, at: [0, 0.1, -0.24], parent: "bow" },
      arrow: { shape: arrow, at: [0, 0.06, -0.05], parent: "bow" },
      lv2: { shape: leafRing(7, { len: 0.34, wide: 0.1, curl: 0.9 }, 0x3f7f35, 0xc6f075, 0.1, 1.1, 0.22), parent: "body" },
      evoA: { shape: join([-1, 0, 1].map((i) => cone(0.035, 0.3, 6).paint(0xffd98a).glow(0.5).rot(-0.5, 0, i * 0.35).move(i * 0.1, 0.95, -0.3)), cyl(0.13, 0.1, 0.4, 10).rot(-0.4, 0, 0).paint(0x7b4d2a).move(0, 0.72, -0.28)), parent: "body" },
      evoB: { shape: join([-1, 1].map((s) => crystal(0.09, 0.6, 5).paint(0xffc86a).glow(0.35).rot(0, 0, -s * 0.95).move(s * 0.2, 1.05, -0.08))), parent: "body" },
    },
  };
}

// ---- 露铃: a sleepy bulb holding a crook of dew bells ----
function dew() {
  const body = sdf([
    S.egg(0, 0.32, 0, 0.36, 0.33, 0.34, { c: 0xf3e3c3 }),
    S.egg(0, 0.62, -0.03, 0.17, 0.16, 0.16, { c: 0x9ad08a }),
    S.limb([0.24, 0.12, 0.08], [0.32, 0.03, 0.16], 0.08, 0.07, { c: 0xe0c59c }),
    S.limb([-0.24, 0.12, 0.08], [-0.32, 0.03, 0.16], 0.08, 0.07, { c: 0xe0c59c }),
  ], { res: 32, k: 0.12 });
  const stripes = join([0, 1, 2, 3, 4, 5, 6].map((i) => tube([[0, 0.66, 0], [0.3, 0.5, 0], [0.365, 0.3, 0], [0.25, 0.08, 0]], [0.004, 0.014], { seg: 12, sides: 5 }).paint(0xd6a06a).rot(0, i * 0.9 + 0.45, 0)));
  const crook = tube([[0, 0.6, -0.05], [0.02, 1.0, -0.2], [0.02, 1.42, -0.2], [0, 1.68, 0.02], [0, 1.6, 0.34], [0, 1.4, 0.42]], [0.065, 0.022], { seg: 26, sides: 9 }).grad(0x4f9a5c, 0xaadf7a, 0.6, 1.6);
  const leaves = join(
    petal({ len: 0.72, wide: 0.2, curl: 1.0, cup: 0.4 }).grad(0x2f7d58, 0x92d676, 0, 0.6).rot(-0.75, 0.9, 0).move(0, 0.62, -0.1),
    petal({ len: 0.62, wide: 0.18, curl: 1.1, cup: 0.4 }).grad(0x2f7d58, 0x92d676, 0, 0.5).rot(-0.75, -1.5, 0).move(0, 0.62, -0.1),
    [0.35, 0.6, 0.8].map((t, i) => { const p = crook.curve.getPointAt(t); return petal({ len: 0.24, wide: 0.07, curl: 0.7, nv: 7 }).grad(0x4f9a5c, 0xc6f0a0, 0, 0.2).rot(-0.6, i * 2.4, 0).move(p.x, p.y, p.z); }),
  );
  const bell = (r, c0, c1) => join(
    lathe([[0.012, 0], [r * 0.4, -0.02], [r * 0.72, -r * 0.5], [r * 0.8, -r * 1.05], [r * 1.18, -r * 1.55], [r * 1.12, -r * 1.56], [r * 0.7, -r * 1.05], [r * 0.6, -r * 0.5], [0.01, -r * 0.2]], 20)
      .paint((p, n, c) => { const a = Math.atan2(p.z, p.x); c.set(c0).lerp(new c.constructor(c1), Math.min(1, -p.y / (r * 1.5))); c.multiplyScalar(0.92 + 0.08 * Math.cos(a * 6)); }).mat(0.42, 0, 0.32),
    sphere(r * 0.28, 10).paint(0xfff2b8).glow(2.2).move(0, -r * 1.45, 0),
    cone(r * 0.35, r * 0.35, 6).paint(0x4f9a5c).move(0, 0.02, 0),
  );
  return {
    h: 1.7,
    parts: {
      body: { shape: join(body, stripes, roots(7, 0.5, 0x8a6a45, 0xc9a678, 0.04)) },
      face: { shape: join(eyes(0.12, 0.045, { tall: 0.5 }).move(0, 0.36, 0.33), blush(0.21).move(0, 0.29, 0.31)), parent: "body" },
      crook: { shape: join(crook, leaves), parent: "body" },
      bell1: { shape: bell(0.2, 0xfff4d8, 0x8fd8ff), at: [0, 1.42, 0.42], parent: "crook" },
      bell2: { shape: bell(0.14, 0xfff4d8, 0xb7c9ff), at: [0.04, 1.66, 0.16], parent: "crook" },
      bell3: { shape: bell(0.12, 0xfff4d8, 0xffc8e8), at: [-0.02, 1.62, -0.1], parent: "crook" },
      lv2: { shape: join([0, 1, 2, 3, 4].map((i) => sphere(0.06, 10).paint(0xbfefff).glow(1.2).move(Math.cos(i * 1.26) * 0.48, 0.1 + (i % 2) * 0.05, Math.sin(i * 1.26) * 0.48))), parent: "body" },
      evoA: { shape: join([0, 1, 2].map((i) => bell(0.1, 0xfff0b0, 0xffb340).move(Math.cos(i * 2.1 + 1) * 0.3, 1.15 - i * 0.08, Math.sin(i * 2.1 + 1) * 0.3 - 0.15))), parent: "crook" },
      evoB: { shape: torus(0.3, 0.018, 40, 6).rot(Math.PI / 2, 0, 0).paint(0xcab8ff).glow(1.6).move(0, 1.86, 0), parent: "crook" },
    },
  };
}

// ---- 潮笛: a round-bellied pipe organ with a horn for a mouth ----
function tide() {
  const body = sdf([
    S.egg(0, 0.4, 0, 0.4, 0.38, 0.36, { c: 0x2a8fa8 }),
    S.egg(0, 0.34, 0.2, 0.26, 0.24, 0.2, { c: 0xbdeee2 }),
    S.limb([0.3, 0.32, 0.1], [0.46, 0.18, 0.24], 0.08, 0.1, { c: 0x23788f }),
    S.limb([-0.3, 0.32, 0.1], [-0.46, 0.18, 0.24], 0.08, 0.1, { c: 0x23788f }),
    S.limb([0.16, 0.12, 0.05], [0.2, 0.03, 0.12], 0.12, 0.1, { c: 0x1d6478 }),
    S.limb([-0.16, 0.12, 0.05], [-0.2, 0.03, 0.12], 0.12, 0.1, { c: 0x1d6478 }),
  ], { res: 36, k: 0.1 });
  const pipe = (h, r, c) => join(
    lathe([[r * 0.7, 0], [r * 0.8, h * 0.5], [r * 0.95, h * 0.85], [r * 1.5, h], [r * 1.42, h + 0.015], [r * 0.8, h * 0.86], [r * 0.6, h * 0.5]], 16).grad(0x1f7d92, c, 0, h),
    torus(r * 0.86, 0.018, 18, 6).rot(Math.PI / 2, 0, 0).paint(0xffcf7a).metal(0.3).move(0, h * 0.42, 0),
    sphere(r * 0.72, 12).scale(1, 0.3, 1).paint(0x7fe9ff).glow(0.9).move(0, h * 0.88, 0),
  );
  const pipes = join(
    [[-0.27, 0.62, 0.085], [-0.1, 0.86, 0.1], [0.11, 1.0, 0.105], [0.29, 0.7, 0.09]].map(([x, h, r], i) => pipe(h, r, [0x74e0c8, 0x5fd0e0, 0x8ee8d8, 0x6cc6f0][i]).rot(-0.18, 0, -x * 0.5).move(x, 0.58, -0.14)),
  );
  const horn = join(
    lathe([[0.075, 0], [0.085, 0.16], [0.12, 0.28], [0.25, 0.4], [0.24, 0.415], [0.1, 0.29], [0.05, 0.12]], 22).grad(0x2f9fb5, 0xffc9a0, 0.1, 0.4).rot(Math.PI / 2, 0, 0),
    torus(0.245, 0.018, 24, 6).paint(0xffe0b8).move(0, 0, 0.405),
    sphere(0.07, 10).paint(0x9ff2ff).glow(1.2).move(0, 0, 0.24),
  );
  return {
    h: 1.55,
    parts: {
      body: { shape: join(body, sphere(0.11, 10).scale(1.6, 0.6, 1).paint(0x4fb56a).move(0.3, 0.73, 0.02), roots(5, 0.45, 0x14505f, 0x2a8fa8, 0.05)) },
      face: { shape: join(eyes(0.2, 0.05).move(0, 0.56, 0.295), blush(0.29, 0xffa090).move(0, 0.47, 0.25)), parent: "body" },
      pipes: { shape: pipes, parent: "body" },
      horn: { shape: horn, at: [0, 0.42, 0.33], parent: "body" },
      lv2: { shape: join([0, 1, 2, 3, 4, 5].map((i) => petal({ len: 0.3, wide: 0.13, curl: 0.7, cup: 0.6 }).grad(0x1f7d92, 0xffb9a0, 0, 0.3).rot(1.2, i * 1.05 + 0.5, 0).move(Math.sin(i * 1.05 + 0.5) * 0.3, 0.06, Math.cos(i * 1.05 + 0.5) * 0.3))), parent: "body" },
      evoA: { shape: join([-1, 1].map((s) => petal({ len: 0.8, wide: 0.24, curl: 0.9, cup: 0.3, wave: 0.12 }).grad(0x2a8fa8, 0xaaf5ff, 0, 0.7).mat(0.25, 0, 0.3).rot(-0.9, s * 1.5, 0).move(s * 0.26, 0.6, -0.1))), parent: "body" },
      evoB: { shape: join(torus(0.6, 0.05, 36, 8).rot(Math.PI / 2, 0, 0).paint(0x8ee8ff).glow(0.5, 0.15).move(0, 0.06, 0), [0, 1, 2, 3].map((i) => sphere(0.07, 10).paint(0xc8fbff).glow(0.7, 0.1).move(Math.cos(i * 1.57) * 0.55, 0.32 + (i % 2) * 0.2, Math.sin(i * 1.57) * 0.55))), parent: "body" },
    },
  };
}

// ---- 岩根: an ancient stump with boulder fists ----
function stone() {
  const bark = 0x7a5a3d;
  const body = sdf([
    S.egg(0, 0.55, 0, 0.46, 0.5, 0.4, { c: bark }),
    S.egg(0, 0.98, -0.02, 0.4, 0.26, 0.36, { c: 0x8c6b48 }),
    S.egg(0, 0.62, 0.24, 0.28, 0.32, 0.2, { c: 0xa98660 }),
    S.limb([0.24, 0.24, 0.02], [0.34, 0.02, 0.1], 0.17, 0.19, { c: 0x5f452e }),
    S.limb([-0.24, 0.24, 0.02], [-0.34, 0.02, 0.1], 0.17, 0.19, { c: 0x5f452e }),
    S.limb([0.3, 0.92, 0], [0.55, 0.9, 0], 0.18, 0.14, { c: bark }),
    S.limb([-0.3, 0.92, 0], [-0.55, 0.9, 0], 0.18, 0.14, { c: bark }),
    S.cut(S.egg(0, 0.72, 0.42, 0.2, 0.035, 0.1, { c: 0x2a1b12 }), 0.03),
  ], { res: 42, k: 0.13, bump: 0.05, bumpFreq: 6 });
  const top = join(
    cyl(0.33, 0.35, 0.08, 20).paint((p, n, c) => c.set(0xe2bd86).multiplyScalar(0.85 + 0.15 * Math.sin(Math.hypot(p.x, p.z) * 70))).move(0, 1.2, -0.02),
    sphere(0.3, 16).scale(1.15, 0.34, 1).grad(0x4f8f3a, 0x9ed65a, 1.1, 1.35).move(-0.12, 1.22, -0.12),
    [[-0.3, 1.2, 0.16], [0.28, 1.12, 0.2], [0.35, 1.18, -0.12]].map(([x, y, z], i) => sphere(0.12, 10).scale(1, 0.5, 1).paint([0x6fae45, 0x5a9a3c, 0x82c04c][i]).move(x, y, z)),
    tube([[0.12, 1.2, -0.04], [0.14, 1.42, -0.04], [0.2, 1.6, 0]], [0.035, 0.018], { seg: 8, sides: 6 }).paint(0x6b8f3a),
    petal({ len: 0.34, wide: 0.13, curl: 0.9 }).grad(0x5fae3c, 0xd2f57a, 0, 0.3).rot(-0.9, 1.2, 0).move(0.19, 1.58, 0),
    petal({ len: 0.28, wide: 0.11, curl: 0.9 }).grad(0x5fae3c, 0xd2f57a, 0, 0.3).rot(-0.9, -1.6, 0).move(0.19, 1.58, 0),
  );
  const fist = (s) => join(
    tube([[0, 0, 0], [s * 0.1, -0.24, 0.06], [s * 0.05, -0.46, 0.14]], [0.12, 0.14], { seg: 8, sides: 9 }).grad(0x5f452e, bark, -0.5, 0),
    rock(0.25, 3 + s, 2).paint((p, n, c) => c.set(0x8e8a80).multiplyScalar(0.75 + 0.35 * Math.max(0, n.y))).mat(0, 0, 0.85).move(s * 0.05, -0.56, 0.17),
    [0, 1, 2].map((i) => rock(0.085, 9 + i, 1).paint(0xa39e92).move(s * 0.05 + (i - 1) * 0.13, -0.6, 0.38)),
    sphere(0.13, 10).scale(1, 0.45, 1).paint(0x6fae45).move(s * 0.05, -0.36, 0.12),
  );
  const plates = join([[0.26, 1.0, 0.26, 0.14], [-0.3, 0.98, 0.22, 0.12], [0, 0.3, 0.36, 0.13], [0.4, 0.5, 0.12, 0.13], [-0.42, 0.46, 0.1, 0.12]].map(([x, y, z, r], i) => rock(r, i + 20, 1).scale(1, 0.8, 0.6).paint(0x8f8b80).mat(0, 0, 0.9).move(x, y, z)));
  return {
    h: 1.65,
    parts: {
      body: { shape: join(body, top, plates, roots(8, 0.66, 0x4a3422, 0x7a5a3d, 0.08)) },
      face: { shape: join([-1, 1].map((s) => sphere(0.06, 12).scale(1.2, 0.8, 0.6).paint(0xffc65a).glow(1.8).move(s * 0.16, 0.92, 0.37)), brow(0.16, 0x4a3422, 1.0, 0.35).scale(1.6, 1, 1.4).move(0, 0, 0.36)), parent: "body" },
      armL: { shape: fist(1), at: [0.58, 0.92, 0], parent: "body" },
      armR: { shape: fist(-1), at: [-0.58, 0.92, 0], parent: "body" },
      lv2: { shape: join([0, 1, 2, 3, 4].map((i) => crystal(0.07, 0.26, 5).paint(0xffc65a).glow(0.6).rot(-0.5, i * 0.7 - 1.4, 0).move(Math.sin(i * 0.7 - 1.4 + Math.PI) * 0.36, 0.95, Math.cos(i * 0.7 - 1.4 + Math.PI) * 0.32))), parent: "body" },
      evoA: { shape: join([-1, 1].map((s) => rock(0.27, 31 + s, 2).scale(1.1, 0.8, 1).paint((p, n, c) => c.set(0x9a958a).multiplyScalar(0.7 + 0.4 * Math.max(0, n.y))).move(s * 0.55, 1.1, -0.02)), [-1, 0, 1].map((i) => rock(0.16, 40 + i, 1).scale(0.7, 1.6, 0.7).paint(0xa8a397).move(i * 0.2, 1.34, -0.24))), parent: "body" },
      evoB: { shape: join(torus(0.52, 0.03, 32, 6).rot(Math.PI / 2, 0, 0).paint(0xffa040).glow(1.6).move(0, 0.24, 0), [-1, 1].map((s) => cone(0.09, 0.42, 7).paint(0xffd08a).rot(0, 0, -s * 0.7).move(s * 0.4, 1.3, 0))), parent: "body" },
    },
  };
}

// ---- 烬百合: a lily that breathes like a small furnace ----
function cinder() {
  const body = sdf([
    S.egg(0, 0.24, -0.04, 0.3, 0.24, 0.32, { c: 0x6b2f2a }),
    S.limb([0, 0.34, -0.12], [0, 0.72, -0.24], 0.15, 0.1, { c: 0x8c3a2c }),
    S.limb([0.2, 0.18, 0.12], [0.3, 0.04, 0.3], 0.09, 0.08, { c: 0x54241f }),
    S.limb([-0.2, 0.18, 0.12], [-0.3, 0.04, 0.3], 0.09, 0.08, { c: 0x54241f }),
    S.limb([0, 0.22, -0.3], [0.1, 0.14, -0.62], 0.1, 0.025, { c: 0x8c3a2c }),
  ], { res: 34, k: 0.12 });
  const spines = join([0, 1, 2, 3].map((i) => petal({ len: 0.24 - i * 0.03, wide: 0.07, curl: 0.4 }).grad(0xd8482a, 0xffc04a, 0, 0.2).mat(0.3, 0, 0.5).rot(-0.9 - i * 0.25, 0, 0).move(0, 0.62 - i * 0.15, -0.3 - i * 0.03)));
  const pet = (len, wide) => petal({ len, wide, curl: -0.75, cup: 0.35, wave: 0.07, thick: 0.02, nv: 18, nu: 9 }).paint((p, n, c) => {
    const t = Math.min(1, p.y / (len * 0.75));
    c.setRGB(1, 0.5 - 0.42 * t, 0.1 - 0.07 * t);
    if (Math.abs(p.x) < 0.02) c.setRGB(1, 0.75, 0.3);
    const f = Math.sin(p.x * 60) * Math.sin(p.y * 46);
    if (f > 0.72 && t < 0.75) c.multiplyScalar(0.35);
  }).mat(0.16, 0, 0.45);
  const head = join(
    sphere(0.17, 14).scale(1, 1, 0.9).grad(0x5a7a30, 0xa33a24, -0.15, 0.1).move(0, 0, -0.1),
    sphere(0.13, 14).paint(0xffd46a).glow(2.4).move(0, 0, 0.04),
    [0, 1, 2].map((i) => pet(0.7, 0.21).rot(1.22, 0, 0).move(0, 0.07, -0.02).rot(0, 0, (i - 1) * 1.05)),
  );
  const jaw = join([0, 1, 2].map((i) => pet(0.6, 0.19).rot(1.25, 0, 0).move(0, 0.06, 0).rot(0, 0, Math.PI + (i - 1) * 1.05)), [-1, 0, 1].map((i) => tube([[0, 0, 0], [i * 0.06, -0.03, 0.2], [i * 0.12, 0.05, 0.36]], [0.016, 0.01], { seg: 8, sides: 5 }).paint(0xffe0a0)), [-1, 0, 1].map((i) => sphere(0.034, 8).paint(0xfff0a8).glow(1.6).move(i * 0.12, 0.05, 0.37)));
  return {
    h: 1.35,
    parts: {
      body: { shape: join(body, spines, leafRing(5, { len: 0.44, wide: 0.13, curl: 1.0, cup: 0.4 }, 0x4a6a2a, 0xc2702e, 0.1, 1.15, 0.14), roots(6, 0.44, 0x3b1a16, 0x6b2f2a, 0.045)) },
      head: { shape: head, at: [0, 0.86, -0.12], parent: "body" },
      face: { shape: join([-1, 1].map((s) => join(sphere(0.055, 12).scale(1, 1.15, 0.6).paint(0x1a0d0a).mat(0, 0.1, 0.1), sphere(0.02, 8).paint(0xffc860).glow(1.8).move(-0.012, 0.022, 0.03)).rot(-0.4, s * 0.5, 0).move(s * 0.13, 0.2, 0.1))), parent: "head" },
      jaw: { shape: jaw, at: [0, -0.02, 0], parent: "head" },
      lv2: { shape: join([0, 1, 2, 3, 4, 5].map((i) => sphere(0.045, 8).paint(0xffa030).glow(2).move(Math.cos(i * 1.05) * 0.42, 0.06 + (i % 3) * 0.06, Math.sin(i * 1.05) * 0.42))), parent: "body" },
      evoA: { shape: join([-1, 1].map((s) => tube([[s * 0.1, 0.1, -0.1], [s * 0.24, 0.34, -0.22], [s * 0.2, 0.56, -0.12]], [0.045, 0.008], { seg: 12, sides: 7 }).grad(0x5a1f18, 0xffc060, 0.1, 0.55)), [-1, 1].map((s) => petal({ len: 0.55, wide: 0.2, curl: 0.4, wave: 0.15 }).grad(0xa82a1e, 0xffb040, 0, 0.5).mat(0.3).rot(-1.1, s * 1.3, 0).move(s * 0.1, -0.2, -0.2))), parent: "head" },
      evoB: { shape: join([0, 1, 2, 3, 4].map((i) => rock(0.11, i + 60, 1).paint((p, n, c) => c.set(n.y > 0.2 ? 0x2b1a18 : 0xff7a28)).mat(0.5, 0, 0.8).move(Math.cos(i * 1.26 + 0.6) * 0.5, 0.08, Math.sin(i * 1.26 + 0.6) * 0.5))), parent: "body" },
    },
  };
}

// ---- 霜莲: a faceted lotus that never quite touches the ground ----
function frost() {
  const ice = (r, h, c0, c1) => crystal(r, h, 5).grad(c0, c1, 0, h, 0.04).mat(0.22, 0, 0.12);
  const ringOf = (n, r, h, tilt, c0, c1, y) => ice(r, h, c0, c1).scale(1, 1, 0.42).rot(0, Math.PI / 2, 0).rot(0, 0, -tilt).ring(n, 0.1).move(0, y, 0);
  const core = sdf([S.egg(0, 0, 0, 0.21, 0.22, 0.2, { c: 0xe6f8ff, r: 0.25 }), S.limb([0, 0.15, 0], [0.05, 0.34, -0.06], 0.08, 0.015, { c: 0x9fdcff, r: 0.2 })], { res: 24, k: 0.08 });
  return {
    h: 1.35,
    parts: {
      body: { shape: join(ringOf(7, 0.15, 0.62, 1.15, 0x1f5cc0, 0x9adfff, 0), cone(0.16, 0.42, 6).rot(Math.PI, 0, 0).grad(0x2f66b8, 0xa8e2ff, -0.3, 0.1).mat(0.15, 0, 0.15).move(0, -0.16, 0)), at: [0, 0.52, 0] },
      mid: { shape: ringOf(6, 0.12, 0.5, 0.72, 0x3a86e0, 0xc4efff, 0.05), parent: "body" },
      core: { shape: core, at: [0, 0.4, 0], parent: "body" },
      face: { shape: join(eyes(0.085, 0.04, { color: 0x14304a }).move(0, 0.02, 0.185), blush(0.14, 0x8ab6ff).move(0, -0.055, 0.17)), parent: "core" },
      orbit: { shape: join([0, 1, 2, 3].map((i) => crystal(0.05, 0.2, 4).paint(0xd6f5ff).mat(0.7, 0, 0.1).move(Math.cos(i * 1.57) * 0.68, (i % 2) * 0.16 - 0.1, Math.sin(i * 1.57) * 0.68))), at: [0, 0.35, 0], parent: "body" },
      base: { shape: join([0, 1, 2, 3, 4, 5].map((i) => crystal(0.07, 0.16 + (i % 3) * 0.05, 5).paint(0x7cc4f4).mat(0.2, 0, 0.12).rot(0.5, i * 1.05, 0).move(Math.sin(i * 1.05) * 0.36, 0, Math.cos(i * 1.05) * 0.36)), torus(0.4, 0.035, 6, 6).rot(Math.PI / 2, 0, 0).move(0, 0.02, 0).paint(0x9ad8ff).mat(0.3, 0, 0.15)) },
      lv2: { shape: ringOf(6, 0.07, 0.34, 0.35, 0x9fdcff, 0xffffff, 0.12).move(0, -0.02, 0), parent: "body" },
      evoA: { shape: join([0, 1, 2, 3, 4].map((i) => crystal(0.05, 0.36 - Math.abs(i - 2) * 0.07, 5).paint(0xffffff).glow(0.7, 0.1).rot(0, 0, (2 - i) * 0.32).move((i - 2) * 0.075, 0.2, -0.04))), parent: "core" },
      evoB: { shape: join([0, 1, 2].map((i) => crystal(0.09, 0.62, 4).paint(0x9fe0ff).glow(0.5, 0.1).rot(Math.PI / 2, 0, 0).move(Math.cos(i * 2.1 + 1.57) * 0.55, 0.55 + Math.sin(i * 2.1 + 1.57) * 0.25, -0.1))), parent: "body" },
    },
  };
}

// ---- 孢伞: a stout mushroom whose cap is a mortar ----
function spore() {
  const body = sdf([
    S.egg(0, 0.36, 0, 0.33, 0.38, 0.31, { c: 0xf1e4c4 }),
    S.egg(0, 0.7, 0, 0.23, 0.2, 0.22, { c: 0xe6d3a8 }),
    S.limb([0.26, 0.4, 0.06], [0.4, 0.26, 0.18], 0.075, 0.09, { c: 0xe0cc9e }),
    S.limb([-0.26, 0.4, 0.06], [-0.4, 0.26, 0.18], 0.075, 0.09, { c: 0xe0cc9e }),
    S.limb([0.14, 0.12, 0.04], [0.17, 0.03, 0.1], 0.13, 0.12, { c: 0xc9b283 }),
    S.limb([-0.14, 0.12, 0.04], [-0.17, 0.03, 0.1], 0.13, 0.12, { c: 0xc9b283 }),
  ], { res: 34, k: 0.1 });
  const skirt = lathe([[0.2, 0.02], [0.3, -0.04], [0.37, -0.14], [0.34, -0.12], [0.2, -0.02]], 26).warp((p) => { p.y += Math.sin(Math.atan2(p.z, p.x) * 9) * 0.018; }).paint(0xfff3d6).move(0, 0.68, 0);
  const cap = join(
    lathe([[0.2, 0.42], [0.3, 0.42], [0.44, 0.36], [0.6, 0.22], [0.68, 0.04], [0.66, -0.05], [0.56, -0.06], [0.3, 0.0], [0.12, 0.03]], 36).paint((p, n, c) => {
      const r = Math.hypot(p.x, p.z);
      if (n.y < -0.1 || p.y < -0.03) c.set(0xd7f08a);
      else c.set(0x7a3fa0).lerp(new c.constructor(0xd0569a), Math.min(1, r / 0.7));
    }).mat(0.03, 0, 0.4),
    // Glowing gills under the brim.
    [...Array(22)].map((_, i) => petal({ len: 0.4, wide: 0.035, curl: 0, cup: 0, nv: 3, nu: 1 }).paint(0xd6ff7a).glow(1).rot(0, 0, -1.45).rot(0, (i / 22) * Math.PI * 2, 0).move(Math.cos((i / 22) * Math.PI * 2) * 0.16, -0.035, -Math.sin((i / 22) * Math.PI * 2) * 0.16)),
    torus(0.23, 0.055, 24, 9).rot(Math.PI / 2, 0, 0).paint(0xf6d9e8).move(0, 0.43, 0),
    cyl(0.18, 0.18, 0.02, 20).paint(0xcdf56a).glow(1.5).move(0, 0.37, 0),
    [[0.4, 0.36, 0.1, 0.085], [0.5, 0.22, 1.1, 0.075], [0.42, 0.34, 2.3, 0.09], [0.57, 0.16, 3.1, 0.06], [0.45, 0.31, 3.9, 0.08], [0.53, 0.2, 4.9, 0.085], [0.4, 0.36, 5.5, 0.055]].map(([r, y, a, s]) => sphere(s, 12).scale(1, 0.45, 1).paint(0xffe6c0).mat(0.25, 0, 0.5).rot(0, 0, -0.6).move(r, y, 0).rot(0, a, 0)),
  );
  const buddy = (x, z, s) => join(cyl(0.05, 0.04, 0.16, 8).paint(0xf1e4c4).move(0, 0.08, 0), sphere(0.12, 12).scale(1, 0.62, 1).grad(0x9a4a9a, 0xe06aa0, -0.05, 0.08).move(0, 0.17, 0)).scale(s).move(x, 0, z);
  return {
    h: 1.35,
    parts: {
      body: { shape: join(body, skirt, buddy(0.46, -0.12, 1), buddy(-0.42, -0.26, 0.75), roots(5, 0.42, 0x8a7348, 0xc9b283, 0.04)) },
      face: { shape: join(eyes(0.115, 0.05).move(0, 0.47, 0.295), brow(0.12, 0x9a7d50, 0.57, -0.25).move(0, 0, 0.28), blush(0.2).move(0, 0.39, 0.265)), parent: "body" },
      cap: { shape: cap, at: [0, 0.8, -0.02], parent: "body" },
      lv2: { shape: join([0, 1, 2, 3, 4, 5, 6].map((i) => sphere(0.04, 8).paint(0xd6ff7a).glow(1.6).move(Math.cos(i * 0.9) * 0.64, -0.13 - (i % 2) * 0.07, Math.sin(i * 0.9) * 0.64))), parent: "cap" },
      evoA: { shape: join([0, 1, 2].map((i) => join(cyl(0.1, 0.13, 0.2, 12).paint(0xd0569a), torus(0.12, 0.028, 16, 6).rot(Math.PI / 2, 0, 0).paint(0xf6d9e8).move(0, 0.1, 0), sphere(0.08, 8).scale(1, 0.4, 1).paint(0xd6ff7a).glow(1.6).move(0, 0.09, 0)).rot(0, 0, -0.55).move(0.42, 0.42, 0).rot(0, i * 2.09 + 0.5, 0))), parent: "cap" },
      evoB: { shape: join([0, 1, 2, 3, 4].map((i) => tube([[0.62, -0.02, 0], [0.7, -0.2, 0.02], [0.66, -0.4, 0]], [0.035, 0.012], { seg: 7, sides: 6 }).paint(0xa8ff4a).glow(0.9).rot(0, i * 1.26, 0))), parent: "cap" },
    },
  };
}

// ---- 雷蕨: a coiled fiddlehead wound around a captured spark ----
function volt() {
  const pts = [[0, 0.3, -0.05], [0, 0.62, -0.26], [0, 1.05, -0.32]];
  for (let i = 0; i <= 17; i++) {
    const a = Math.PI * 0.95 - i * 0.5;
    const r = 0.42 * (1 - i / 21);
    pts.push([0, 1.22 + Math.sin(a) * r * 0.95, 0.08 + Math.cos(a) * r]);
  }
  const stem = tube(pts, (t) => 0.095 * (1 - t * 0.62), { seg: 72, sides: 10 }).paint((p, n, c) => c.set(0x3a3f8f).lerp(new c.constructor(0x9d7bff), Math.min(1, Math.max(0, (p.y - 0.4) / 0.9))));
  const fuzz = [];
  for (let i = 6; i < 40; i++) {
    const t = i / 46;
    const p = stem.curve.getPointAt(t);
    const tan = stem.curve.getTangentAt(t);
    const len = 0.17 * (1 - t * 0.55);
    for (const s of [-1, 1])
      fuzz.push(petal({ len, wide: 0.035, curl: 0.6, nv: 4, nu: 2 }).grad(0x5b4fd0, 0xd9b8ff, 0, len).mat(0.3, 0, 0.5).rot(Math.atan2(tan.z, tan.y) , 0, 0).rot(0, 0, -s * 1.15).move(p.x + s * 0.05, p.y, p.z));
  }
  const bolts = join([0, 1, 2, 3, 4, 5].map((i) => { const p = stem.curve.getPointAt(0.12 + i * 0.1); return sphere(0.03, 8).paint(0xf0d0ff).glow(2).move(p.x, p.y, p.z - 0.075); }));
  const base = sdf([
    S.egg(0, 0.28, 0, 0.36, 0.29, 0.33, { c: 0x4a49a8 }),
    S.egg(0, 0.24, 0.16, 0.23, 0.18, 0.18, { c: 0xc9b8ff }),
    S.limb([0.18, 0.12, 0.08], [0.24, 0.03, 0.18], 0.1, 0.09, { c: 0x35357e }),
    S.limb([-0.18, 0.12, 0.08], [-0.24, 0.03, 0.18], 0.1, 0.09, { c: 0x35357e }),
  ], { res: 30, k: 0.1 });
  const rings = join([0.5, 0.6, 0.7].map((y, i) => torus(0.17 - i * 0.018, 0.026, 22, 7).rot(Math.PI / 2 - 0.45, 0, 0).paint(0xffc46a).metal(0.28).move(0, y, -0.17 - i * 0.045)));
  return {
    h: 1.75,
    parts: {
      body: { shape: join(base, rings, roots(7, 0.5, 0x232456, 0x4a49a8, 0.045)) },
      face: { shape: join(eyes(0.115, 0.05).move(0, 0.37, 0.3), blush(0.2, 0xff8ad0).move(0, 0.29, 0.29)), parent: "body" },
      coil: { shape: join(stem, fuzz, bolts), parent: "body" },
      orb: { shape: join(sphere(0.12, 18).paint(0xf3e2ff).glow(3), torus(0.17, 0.012, 24, 5).paint(0xc89bff).glow(2.2).rot(0.6, 0.4, 0)), at: [0, 1.2, 0.09], parent: "coil" },
      lv2: { shape: leafRing(6, { len: 0.4, wide: 0.1, curl: 1, cup: 0.4 }, 0x35357e, 0xc89bff, 0.08, 1.15, 0.24), parent: "body" },
      evoA: { shape: join([0, 1, 2, 3].map((i) => join(tube([[0.3, 0.2, 0], [0.5, 0.4, 0], [0.52, 0.62, 0]], [0.03, 0.014], { seg: 8, sides: 6 }).paint(0x6b5fd8), sphere(0.055, 10).paint(0xf0d0ff).glow(2.4).move(0.52, 0.66, 0)).rot(0, i * 1.57 + 0.78, 0))), parent: "body" },
      evoB: { shape: join([-1, 1].map((s) => tube([[s * 0.08, 1.62, 0.05], [s * 0.26, 1.72, 0.05], [s * 0.2, 1.86, 0.05], [s * 0.4, 2.02, 0.05]], [0.035, 0.008], { seg: 14, sides: 6 }).paint(0xffe07a).glow(1.6))), parent: "coil" },
    },
  };
}

// ---- 风絮: a dandelion clock that spins its own weather ----
function gale() {
  const seeds = [];
  const N = 150;
  for (let i = 0; i < N; i++) {
    const y = 1 - (2 * (i + 0.5)) / N;
    const a = i * 2.39996;
    const r = Math.sqrt(1 - y * y);
    const nz = Math.sin(a) * r;
    const nx = Math.cos(a) * r;
    if (nz > 0.8) continue; // leave room for the face
    const L = 0.46 + (i % 3) * 0.03;
    seeds.push(join(
      cyl(0.006, 0.004, L - 0.16, 4).paint(0xd8f5e6).move(0, (L + 0.16) / 2 - 0.04, 0),
      [0, 1, 2, 3, 4].map((k) => petal({ len: 0.13, wide: 0.016, curl: 0.3, nv: 2, nu: 1, thick: 0.004 }).paint(k % 2 ? 0xffffff : 0xc6ffe6).mat(0.38, 0, 0.8).rot(0.95, k * 1.257, 0).move(0, L - 0.06, 0)),
    ).rot(0, 0, -Math.acos(y)).rot(0, -Math.atan2(nz, nx), 0));
  }
  const core = join(sphere(0.2, 18).grad(0xf7c96a, 0xfff0c0, -0.2, 0.2), torus(0.19, 0.03, 20, 6).paint(0x9fe0b8).rot(0, 0, 0).move(0, 0, 0.02).scale(1, 1, 0.8));
  const stem = tube([[0, 0.02, 0], [0.05, 0.3, -0.04], [-0.04, 0.6, 0.02], [0, 0.95, 0]], [0.06, 0.04], { seg: 18, sides: 8 }).grad(0x3f8f62, 0xa8e0a0, 0, 0.9);
  const serrated = petal({ len: 0.72, wide: 0.17, curl: 1.25, cup: 0.3, nv: 22 }).warp((p) => { p.x *= 0.72 + 0.4 * Math.abs(Math.sin(p.y * 24)); }).grad(0x2f7d52, 0x9fe08a, 0, 0.5);
  return {
    h: 1.75,
    parts: {
      body: { shape: join(stem, serrated.rot(1.05, Math.PI / 2, 0).ring(6, 0.05), sphere(0.13, 12).scale(1, 0.6, 1).paint(0x3f8f62).move(0, 0.05, 0)) },
      puff: { shape: join(seeds), at: [0, 1.12, 0], parent: "body" },
      core: { shape: core, at: [0, 1.12, 0.05], parent: "body" },
      face: { shape: join(eyes(0.08, 0.042).move(0, 0.03, 0.185), blush(0.13).move(0, -0.045, 0.175), sphere(0.028, 8).scale(1, 0.9, 0.4).paint(0x7a3a30).move(0, -0.07, 0.19)), parent: "core" },
      ribbon: { shape: join([0, 1, 2].map((i) => tube([0, 0.3, 0.6, 0.9, 1.2, 1.5].map((t) => [Math.cos(t + i * 2.09) * 0.72, 0.05 * Math.sin(t * 4), Math.sin(t + i * 2.09) * 0.72]), (t) => 0.022 * Math.sin(Math.PI * t) + 0.002, { seg: 16, sides: 5 }).paint(0xd6fff0).glow(0.8))), at: [0, 1.0, 0], parent: "body" },
      lv2: { shape: join([0, 1, 2, 3, 4].map((i) => join(cyl(0.01, 0.008, 0.3, 5).paint(0x9fe0b8).move(0, 0.15, 0), sphere(0.055, 8).paint(0xffffff).mat(0.5).move(0, 0.33, 0)).rot(0.55, i * 1.257, 0).move(0, 0.04, 0))), parent: "body" },
      evoA: { shape: join(torus(0.56, 0.02, 44, 6).rot(Math.PI / 2, 0, 0).paint(0xbfffe0).glow(1.4), torus(0.66, 0.012, 44, 6).rot(Math.PI / 2 + 0.3, 0, 0).paint(0xffffff).glow(1.2)), at: [0, 1.12, 0], parent: "body" },
      evoB: { shape: join([0, 1, 2].map((i) => petal({ len: 0.85, wide: 0.16, curl: 0.5, cup: 0.2 }).grad(0x63c9a0, 0xeafff6, 0, 0.8).mat(0.2).rot(0.15, 0, 0).rot(0, 0, -1.25).move(0.12, 0, 0).rot(0, i * 2.09, 0))), at: [0, 0.62, 0], parent: "body" },
    },
  };
}

// ---- 曦塔: a tall flower that cups a prism of daylight ----
function dawn() {
  const body = sdf([
    S.egg(0, 0.3, 0, 0.32, 0.3, 0.3, { c: 0xf6ead2 }),
    S.limb([0, 0.5, 0], [0, 0.98, 0], 0.13, 0.085, { c: 0xe8c987 }),
    S.egg(0, 1.0, 0, 0.17, 0.1, 0.17, { c: 0xd9a24c, m: 0.4, r: 0.35 }),
  ], { res: 36, k: 0.14 });
  const spiral = join([0, 1].map((k) => tube([...Array(14)].map((_, i) => { const a = i * 0.75 + k * Math.PI; const r = 0.15 - i * 0.004; return [Math.cos(a) * r, 0.46 + i * 0.04, Math.sin(a) * r]; }), 0.016, { seg: 50, sides: 6 }).paint(0xffc65a).metal(0.25)));
  const gild = (len, wide, tilt, n, c0, c1, m = 0.35) => petal({ len, wide, curl: -0.55, cup: 0.5, thick: 0.025 }).grad(c0, c1, 0, len).mat(0.12, m, 0.3).rot(tilt, Math.PI / 2, 0).ring(n, 0.09);
  const crown = join(gild(0.55, 0.14, 0.85, 6, 0xc98a34, 0xffe2a0), gild(0.36, 0.1, 1.35, 6, 0xf0e0c0, 0xffffff, 0).rot(0, 0.5, 0));
  const prism = join(crystal(0.15, 0.62, 6).paint((p, n, c) => c.setHSL(0.11 + 0.09 * Math.sin(Math.atan2(n.z, n.x) * 3), 0.8, 0.82)).mat(1.1, 0, 0.06), crystal(0.08, 0.32, 6).paint(0xffffff).glow(2.6).move(0, 0.14, 0));
  return {
    h: 1.95,
    parts: {
      body: { shape: join(body, spiral, leafRing(6, { len: 0.5, wide: 0.15, curl: 1.0, cup: 0.4 }, 0x7a8f3a, 0xf0dc86, 0.06, 1.1, 0.16), roots(6, 0.42, 0xa07a40, 0xe8c987, 0.04)) },
      face: { shape: join(eyes(0.105, 0.046).move(0, 0.35, 0.28), blush(0.18).move(0, 0.27, 0.27)), parent: "body" },
      crown: { shape: crown, at: [0, 1.0, 0], parent: "body" },
      prism: { shape: prism, at: [0, 1.16, 0], parent: "body" },
      halo: { shape: join(torus(0.34, 0.014, 40, 6).paint(0xffe9a0).glow(1.8), [0, 1, 2, 3, 4, 5, 6, 7].map((i) => crystal(0.022, 0.12, 4).paint(0xffe9a0).glow(1.8).move(0, 0.35, 0).rot(0, 0, i * 0.785))), at: [0, 1.48, -0.04], parent: "body" },
      lv2: { shape: join([0, 1, 2, 3].map((i) => crystal(0.05, 0.22, 5).paint(0xffe9a0).glow(1).move(Math.cos(i * 1.57 + 0.78) * 0.45, 0.12, Math.sin(i * 1.57 + 0.78) * 0.45))), parent: "body" },
      evoA: { shape: join([0, 1, 2].map((i) => crystal(0.07, 0.34, 3).paint([0xff9ac0, 0x9affd0, 0x9ac8ff][i]).glow(1.3).move(Math.cos(i * 2.09) * 0.44, 0.02, Math.sin(i * 2.09) * 0.44))), at: [0, 1.3, 0], parent: "body" },
      evoB: { shape: join(torus(0.5, 0.024, 48, 7).paint(0xffb340).glow(2), [...Array(12)].map((_, i) => cone(0.035, i % 2 ? 0.16 : 0.26, 5).paint(0xffb340).glow(1.6).move(0, 0.6, 0).rot(0, 0, i * 0.5236))), at: [0, 1.48, -0.1], parent: "body" },
    },
  };
}

export const wardenModels = { thorn, dew, tide, stone, cinder, frost, spore, volt, gale, dawn };
