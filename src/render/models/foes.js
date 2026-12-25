import { join, sphere, cyl, cone, torus, lathe, tube, box, gear, rivets, capsule, petal } from "../geo.js";
import { fbm2 } from "../../sim/hex.js";

// The Rusttide: scrap that learned to walk. Everything faces +Z, feet at y = 0.
const RUST = [0x8a4526, 0xb8622f];
const IRON = [0x34363d, 0x5b5f69];
const BRASS = [0x9c6a24, 0xe0b050];
const VERD = [0x2f6b62, 0x63b09c];
const LENS = 0xff5a12;

// Weathered metal: two tones broken by rust blooms and edge wear.
const worn = (s, [a, b] = RUST, rust = 0.35, rough = 0.5) =>
  s.paint((p, n, c) => {
    const v = fbm2(p.x * 7 + p.z * 5 + 20, p.y * 7 + p.z * 3 + 20, 4);
    c.set(a).lerp(new c.constructor(b), v);
    const bloom = fbm2(p.x * 4 + 70, p.y * 4 - p.z * 4 + 70, 8);
    if (bloom > 1 - rust * 1.35) c.lerp(new c.constructor(0x7c3416), 0.75);
    c.multiplyScalar(0.82 + 0.25 * Math.max(0, n.y));
  }).metal(rough, 0.62);
const lens = (r, c = LENS) => join(torus(r * 1.12, r * 0.28, 20, 7).paint(0x2b2c31).metal(0.35), sphere(r, 14).scale(1, 1, 0.5).paint(c).glow(2.4), sphere(r * 0.3, 8).paint(0xfff0d0).glow(2.4).move(-r * 0.3, r * 0.32, r * 0.42));
const strut = (pts, r = 0.03, tone = IRON) => worn(tube(pts, r, { seg: 8, sides: 7 }), tone, 0.2);
const joint = (x, y, z, r = 0.045) => worn(sphere(r, 10), BRASS, 0.1).move(x, y, z);

function scuttler() {
  const shell = join(
    worn(lathe([[0, 0.3], [0.13, 0.285], [0.27, 0.2], [0.34, 0.06], [0.33, 0], [0.26, 0.02], [0, 0.1]], 22).scale(1, 1, 1.18), RUST, 0.4),
    [0.28, 0.86, 1.44].map((a) => worn(torus(0.33, 0.016, 24, 6, Math.PI).rot(0, 0, 0).scale(1, 0.86, 1).move(0, 0.01, (a - 0.86) * 0.38), BRASS, 0.2)),
    rivets(12, 0.325, 0.016).scale(1, 1, 1.18).move(0, 0.045, 0).paint(0xd8a850).metal(0.3),
    worn(gear(0.13, 9, 0.04), BRASS, 0.15).rot(Math.PI / 2 - 0.12, 0, 0).move(0, 0.31, -0.05),
  ).move(0, 0.2, 0);
  const leg = (s, z) => join(strut([[s * 0.2, 0.22, z], [s * 0.4, 0.33, z * 1.25], [s * 0.5, 0.02, z * 1.5]], [0.032, 0.014]), joint(s * 0.4, 0.33, z * 1.25, 0.036));
  return {
    h: 0.75,
    parts: {
      body: { shape: join(shell, worn(sphere(0.2, 14).scale(1.2, 0.6, 1.4), IRON).move(0, 0.2, 0)) },
      head: { shape: join(worn(sphere(0.14, 14).scale(1.15, 0.9, 1), IRON, 0.25), lens(0.075).move(0, 0.02, 0.11), [-1, 1].map((s) => [strut([[s * 0.07, 0.08, 0.04], [s * 0.14, 0.24, 0.08], [s * 0.2, 0.28, 0.2]], [0.012, 0.007]), sphere(0.022, 7).paint(LENS).glow(1.6).move(s * 0.2, 0.28, 0.2)]), [-1, 1].map((s) => worn(cone(0.03, 0.14, 6), BRASS).rot(Math.PI / 2, 0, -s * 0.4).move(s * 0.07, -0.07, 0.15))), at: [0, 0.24, 0.36], parent: "body" },
      legsA: { shape: join(leg(1, 0.2), leg(-1, 0), leg(1, -0.2)), parent: "body" },
      legsB: { shape: join(leg(-1, 0.2), leg(1, 0), leg(-1, -0.2)), parent: "body" },
    },
  };
}

function springer() {
  const coil = tube([...Array(46)].map((_, i) => { const a = i * 0.62; const t = i / 45; const r = 0.13 + 0.05 * Math.sin(t * Math.PI); return [Math.cos(a) * r, t * 0.5, Math.sin(a) * r]; }), 0.026, { seg: 150, sides: 7 });
  return {
    h: 1.05,
    parts: {
      foot: { shape: join(worn(cyl(0.2, 0.15, 0.07, 14), IRON).move(0, 0.035, 0), worn(torus(0.19, 0.025, 20, 6), BRASS).rot(Math.PI / 2, 0, 0).move(0, 0.03, 0)) },
      coil: { shape: coil.paint(0xaab2bd).metal(0.22, 0.95), at: [0, 0.06, 0] },
      body: {
        shape: join(
          worn(sphere(0.24, 20).scale(1, 1.05, 1), RUST, 0.35).move(0, 0.2, 0),
          worn(lathe([[0, 0.3], [0.17, 0.25], [0.265, 0.08], [0.33, 0.03], [0.33, 0.01], [0.24, 0.03]], 22), VERD, 0.35).move(0, 0.22, -0.01),
          worn(torus(0.245, 0.022, 24, 6), BRASS).rot(Math.PI / 2, 0, 0).move(0, 0.19, 0),
          lens(0.1).move(0, 0.13, 0.215),
          strut([[0, 0.5, -0.02], [0.02, 0.66, -0.08], [0.1, 0.72, -0.12]], [0.014, 0.008]),
          sphere(0.032, 8).paint(LENS).glow(2).move(0.1, 0.72, -0.12),
          [-1, 1].map((s) => join(strut([[s * 0.22, 0.2, 0], [s * 0.36, 0.1, 0.06], [s * 0.36, -0.02, 0.17]], [0.026, 0.02]), worn(cone(0.04, 0.16, 6), BRASS).rot(Math.PI / 2 + 0.6, 0, 0).move(s * 0.36, -0.07, 0.23))),
        ),
        at: [0, 0.54, 0],
      },
    },
  };
}

const boot = (s, h = 0.3, r = 0.075) => join(worn(capsule(r * 0.75, h * 0.6, 10), IRON).move(0, -h * 0.45, 0), joint(0, -h * 0.5, 0.03, r * 0.75), worn(box(r * 2.4, r * 1.3, r * 3.4, 0.03), RUST, 0.4).move(0, -h + r * 0.6, r * 0.55));

function kettle() {
  const pot = worn(lathe([[0, 0], [0.26, 0.01], [0.37, 0.1], [0.42, 0.28], [0.37, 0.48], [0.24, 0.6], [0.22, 0.62], [0, 0.62]], 30), VERD, 0.45, 0.42);
  return {
    h: 1.3,
    parts: {
      body: {
        shape: join(pot,
          [0.1, 0.47].map((y, i) => worn(torus([0.375, 0.375][i], 0.022, 30, 6), BRASS).rot(Math.PI / 2, 0, 0).move(0, y, 0)),
          rivets(16, 0.425, 0.018).move(0, 0.28, 0).paint(0xd8a850).metal(0.3),
          worn(tube([[0, 0.2, 0.36], [0, 0.26, 0.55], [0, 0.46, 0.66], [0, 0.56, 0.74]], [0.1, 0.05], { seg: 14, sides: 10, cap: false }), VERD, 0.4),
          worn(torus(0.055, 0.016, 14, 6), BRASS).rot(0.9, 0, 0).move(0, 0.565, 0.745),
          worn(box(0.5, 0.13, 0.08, 0.03), IRON).move(0, 0.42, 0.33),
          [-1, 1].map((s) => lens(0.062).move(s * 0.13, 0.42, 0.375)),
          worn(torus(0.4, 0.028, 26, 7, Math.PI), IRON, 0.2).rot(0, Math.PI / 2, 0).move(0, 0.52, 0),
          [0, 1, 2].map((i) => box(0.05, 0.12, 0.02, 0.01).paint(0xff8a30).glow(1.5).move((i - 1) * 0.09, 0.14, 0.375)),
        ),
        at: [0, 0.3, 0],
      },
      lid: { shape: join(worn(lathe([[0, 0.12], [0.1, 0.11], [0.235, 0.03], [0.25, 0], [0, 0.01]], 26), VERD, 0.3), worn(sphere(0.055, 10), BRASS).move(0, 0.15, 0)), at: [0, 0.62, 0], parent: "body" },
      armL: { shape: join(strut([[0, 0, 0], [0.13, -0.12, 0.04], [0.12, -0.28, 0.14]], [0.045, 0.036]), worn(sphere(0.085, 12), BRASS).move(0.12, -0.32, 0.16)), at: [0.38, 0.36, 0], parent: "body" },
      armR: { shape: join(strut([[0, 0, 0], [-0.13, -0.12, 0.04], [-0.12, -0.28, 0.14]], [0.045, 0.036]), worn(sphere(0.085, 12), BRASS).move(-0.12, -0.32, 0.16)), at: [-0.38, 0.36, 0], parent: "body" },
      legL: { shape: boot(1, 0.34, 0.09), at: [0.18, 0.34, 0] },
      legR: { shape: boot(-1, 0.34, 0.09), at: [-0.18, 0.34, 0] },
    },
  };
}

function moth() {
  const wing = (s) => {
    const plates = [0, 1, 2, 3].map((i) => {
      const len = 0.72 - i * 0.1;
      return join(
        worn(petal({ len, wide: 0.13, curl: 0.3, cup: 0.15, thick: 0.012, nv: 8, nu: 4 }), [BRASS, RUST, VERD, IRON][i], 0.35),
        strut([[0, 0, 0.02], [0, len * 0.9, 0.05]], 0.012, IRON),
        sphere(0.03, 8).scale(1, 1, 0.5).paint(0xffb050).glow(1.5).move(0, len * 0.68, 0.05 + len * 0.05),
      ).rot(0, 0, -s * (1.05 + i * 0.32)).rot(-Math.PI / 2, 0, 0).move(0, -i * 0.012, 0);
    });
    return join(plates);
  };
  const cage = join(
    sphere(0.14, 16).scale(1, 1.25, 1).paint(0xffb347).glow(2.6),
    [0, 1, 2, 3, 4, 5].map((i) => worn(torus(0.17, 0.012, 20, 5, Math.PI), IRON).rot(0, 0, Math.PI / 2).scale(1, 1.25, 1).rot(0, i * 1.047, 0)),
    [-0.2, 0.2].map((y) => worn(cyl(0.09, 0.09, 0.05, 14), BRASS).move(0, y, 0)),
  ).rot(Math.PI / 2 - 0.3, 0, 0);
  return {
    h: 1,
    parts: {
      body: { shape: join(cage, worn(sphere(0.12, 14), RUST).move(0, 0.09, 0.27), [-1, 1].map((s) => [lens(0.05).rot(0, s * 0.5, 0).move(s * 0.07, 0.1, 0.36), strut([[s * 0.04, 0.17, 0.3], [s * 0.12, 0.36, 0.36], [s * 0.24, 0.42, 0.44]], [0.012, 0.006]), sphere(0.024, 7).paint(LENS).glow(1.8).move(s * 0.24, 0.42, 0.44)]), worn(tube([[0, -0.08, -0.22], [0, -0.16, -0.42], [0, -0.12, -0.58]], [0.07, 0.015], { seg: 8, sides: 8 }), RUST)) },
      wingL: { shape: wing(1), at: [0.08, 0.08, 0.05], parent: "body" },
      wingR: { shape: wing(-1), at: [-0.08, 0.08, 0.05], parent: "body" },
    },
  };
}

function saw() {
  return {
    h: 1.45,
    parts: {
      body: {
        shape: join(
          worn(box(0.62, 0.55, 0.5, 0.1, 3), RUST, 0.5).move(0, 0.3, 0),
          worn(box(0.68, 0.1, 0.56, 0.04), IRON).move(0, 0.08, 0),
          worn(box(0.5, 0.16, 0.2, 0.05), IRON).move(0, 0.62, 0.06),
          lens(0.085).move(0, 0.62, 0.17),
          [-1, 1].map((s) => join(worn(cyl(0.06, 0.05, 0.42, 12), IRON).rot(-0.25, 0, 0).move(s * 0.2, 0.72, -0.22), worn(torus(0.055, 0.014, 14, 6), BRASS).rot(Math.PI / 2 - 0.25, 0, 0).move(s * 0.2, 0.92, -0.27))),
          [0, 1, 2, 3].map((i) => box(0.38, 0.025, 0.02, 0.008).paint(0xff7a28).glow(1.3).move(0, 0.2 + i * 0.065, 0.252)),
          worn(gear(0.16, 10, 0.05), BRASS).rot(0, Math.PI / 2, 0).move(0.34, 0.36, -0.03),
          worn(gear(0.1, 8, 0.05), BRASS).rot(0, Math.PI / 2, 0).move(0.35, 0.19, 0.12),
        ),
        at: [0, 0.4, 0],
      },
      arm: { shape: join(strut([[-0.16, 0, 0], [-0.2, 0.06, 0.24], [-0.05, 0.0, 0.46]], 0.05), strut([[0.16, 0, 0], [0.2, 0.06, 0.24], [0.05, 0.0, 0.46]], 0.05), joint(-0.2, 0.06, 0.24, 0.065), joint(0.2, 0.06, 0.24, 0.065), worn(box(0.16, 0.12, 0.12, 0.03), IRON).move(0, 0, 0.44)), at: [0, 0.32, 0.2], parent: "body" },
      blade: { shape: join(gear(0.34, 16, 0.02, { hole: 0.16, tooth: 0.24, bevel: 0.006 }).paint((p, n, c) => c.set(Math.hypot(p.x, p.y) > 0.27 ? 0xe8edf2 : 0x9aa0aa)).metal(0.18, 0.95), torus(0.2, 0.012, 24, 5).paint(0xff8a30).glow(0.7), worn(cyl(0.07, 0.07, 0.08, 12), BRASS).rot(Math.PI / 2, 0, 0)).rot(0, Math.PI / 2, 0), at: [0, 0, 0.62], parent: "arm" },
      legL: { shape: boot(1, 0.46, 0.1), at: [0.2, 0.46, 0] },
      legR: { shape: boot(-1, 0.46, 0.1), at: [-0.2, 0.46, 0] },
    },
  };
}

function mender() {
  const canopy = [];
  for (let i = 0; i < 8; i++) {
    if (i === 3) continue; // one torn panel
    canopy.push(petal({ len: 0.62, wide: 0.235, curl: 0.6, cup: -0.12, tip: 0.5, base: 0.05, nv: 8, nu: 5 }).grad(i % 2 ? 0x3f7f74 : 0xc9b48a, i % 2 ? 0x2a5a54 : 0x9c8455, 0, 0.6).mat(0.03, 0, 0.8).rot(1.42, i * 0.785, 0));
  }
  return {
    h: 1.75,
    parts: {
      body: {
        shape: join(
          worn(lathe([[0, 0], [0.13, 0], [0.19, 0.1], [0.16, 0.34], [0.1, 0.46], [0, 0.48]], 18), BRASS, 0.3),
          sphere(0.1, 14).scale(1, 1.2, 0.7).paint(0x8dff9a).glow(1.8).move(0, 0.2, 0.13), torus(0.115, 0.016, 18, 6).scale(1, 1.2, 1).paint(0x34363d).metal(0.4).move(0, 0.2, 0.15),
          worn(sphere(0.13, 14).scale(1, 0.9, 1), IRON).move(0, 0.6, 0), worn(cyl(0.16, 0.12, 0.06, 14), RUST).move(0, 0.7, 0),
          [-1, 1].map((s) => lens(0.042, 0x9affa0).move(s * 0.055, 0.6, 0.115)),
          worn(box(0.26, 0.24, 0.14, 0.04), RUST).move(0, 0.26, -0.18),
          strut([[0.15, 0.36, 0], [0.32, 0.4, 0.1], [0.27, 0.62, 0.12]], [0.035, 0.028]),
          strut([[-0.15, 0.36, 0], [-0.32, 0.22, 0.08], [-0.3, 0.1, 0.24]], [0.035, 0.028]),
          join(worn(torus(0.05, 0.02, 14, 6, 4.4), IRON), worn(box(0.03, 0.2, 0.02, 0.008), IRON).move(0, -0.13, 0)).rot(0.6, 0, 0.4).move(-0.3, 0.13, 0.32),
        ),
        at: [0, 0.42, 0],
      },
      umbrella: { shape: join(cyl(0.016, 0.016, 0.62, 7).paint(0x5b3a22).move(0, 0.02, 0), canopy.map((c) => c.move(0, 0.33, 0)), worn(cone(0.03, 0.12, 7), BRASS).move(0, 0.38, 0), [0, 1, 2, 3, 4, 5, 6, 7].map((i) => strut([[0, 0.31, 0], [0.32, 0.18, 0], [0.5, -0.02, 0]], 0.008).rot(0, i * 0.785 + 0.39, 0))), at: [0.27, 0.86, 0.12], parent: "body" },
      legL: { shape: boot(1, 0.46, 0.06), at: [0.09, 0.46, 0] },
      legR: { shape: boot(-1, 0.46, 0.06), at: [-0.09, 0.46, 0] },
    },
  };
}

function brood() {
  const eye = (x, y, z, a, r) => sphere(r, 10).paint(LENS).glow(2.2).move(x, y, z).rot(0, a, 0);
  return {
    h: 1.35,
    parts: {
      body: {
        shape: join(
          worn(lathe([[0, 0], [0.34, 0], [0.42, 0.05], [0.42, 0.62], [0.36, 0.72], [0.27, 0.77], [0.27, 0.83], [0, 0.83]], 30), IRON, 0.55),
          [0.09, 0.34, 0.6].map((y) => worn(torus(0.424, 0.02, 32, 6), RUST).rot(Math.PI / 2, 0, 0).move(0, y, 0)),
          [-0.75, 0, 0.75].map((a) => join(box(0.2, 0.13, 0.05, 0.04).paint(0x120c0a).mat(0, 0, 0.9).move(0, 0.47, 0.405), [-1, 1].map((s) => sphere(0.028, 8).paint(LENS).glow(2.4).move(s * 0.045, 0.475, 0.432))).rot(0, a, 0)),
          [-0.4, 0.4].map((a) => join(box(0.16, 0.11, 0.05, 0.04).paint(0x120c0a).mat(0, 0, 0.9).move(0, 0.215, 0.405), eye(0.02, 0.22, 0.432, 0, 0.03)).rot(0, a, 0)),
          rivets(14, 0.43, 0.02).move(0, 0.34, 0).paint(0xd8a850).metal(0.3),
          [-1, 1].map((s) => worn(torus(0.09, 0.022, 16, 6), BRASS).move(s * 0.47, 0.55, 0)),
        ),
        at: [0, 0.26, 0],
      },
      lid: { shape: join(worn(lathe([[0, 0.1], [0.2, 0.085], [0.31, 0.03], [0.31, -0.02], [0, -0.02]], 26), RUST, 0.4), worn(gear(0.12, 8, 0.05), BRASS).rot(Math.PI / 2, 0, 0).move(0, 0.12, 0)), at: [0, 0.84, 0], parent: "body" },
      legsA: { shape: join([[0.24, 0.2], [-0.24, -0.2]].map(([x, z]) => boot(1, 0.3, 0.09).move(x, 0, z))), at: [0, 0.3, 0] },
      legsB: { shape: join([[-0.24, 0.2], [0.24, -0.2]].map(([x, z]) => boot(1, 0.3, 0.09).move(x, 0, z))), at: [0, 0.3, 0] },
    },
  };
}

function magnet() {
  const horseshoe = join(
    torus(0.27, 0.085, 28, 10, Math.PI).paint(0xb32c2c).metal(0.35, 0.4),
    [-1, 1].map((s) => join(cyl(0.085, 0.085, 0.2, 14).paint(0xb32c2c).metal(0.35, 0.4).move(s * 0.27, -0.1, 0), cyl(0.09, 0.09, 0.12, 14).paint(0xdde3ea).metal(0.2, 0.9).move(s * 0.27, -0.25, 0), sphere(0.06, 10).paint(0x7fc8ff).glow(2).move(s * 0.27, -0.32, 0))),
  ).rot(0, 0, Math.PI);
  return {
    h: 1.55,
    parts: {
      body: { shape: join(worn(lathe([[0, 0], [0.18, 0.02], [0.28, 0.16], [0.24, 0.38], [0.1, 0.5], [0, 0.52]], 22), IRON, 0.3), lens(0.12, 0x7fc8ff).move(0, 0.24, 0.24), [0.1, 0.36].map((y, i) => worn(torus([0.26, 0.255][i], 0.018, 24, 6), BRASS).rot(Math.PI / 2, 0, 0).move(0, y, 0)), [0, 1, 2, 3].map((i) => worn(torus(0.085, 0.014, 16, 5), BRASS).rot(Math.PI / 2, 0, 0).move(0, 0.5 + i * 0.045, 0))), at: [0, 0.38, 0] },
      crown: { shape: horseshoe, at: [0, 0.86, 0], parent: "body" },
      ringA: { shape: torus(0.5, 0.012, 44, 5).rot(Math.PI / 2, 0, 0).paint(0x7fc8ff).glow(1.6), at: [0, 0.3, 0], parent: "body" },
      legL: { shape: boot(1, 0.4, 0.075), at: [0.14, 0.42, 0] },
      legR: { shape: boot(-1, 0.4, 0.075), at: [-0.14, 0.42, 0] },
    },
  };
}

function dredger() {
  const hull = join(
    worn(lathe([[0, 0.92], [0.3, 0.9], [0.72, 0.7], [1.0, 0.36], [1.06, 0.12], [0.96, 0], [0, -0.1]], 34).scale(1.12, 1, 0.95), RUST, 0.55),
    [0.36, 0.7].map((y, i) => worn(torus([1.02, 0.74][i], 0.045, 40, 7), IRON).rot(Math.PI / 2, 0, 0).scale(1.12, 1, 0.95).move(0, y, 0)),
    rivets(26, 1.05, 0.035).scale(1.12, 1, 0.95).move(0, 0.2, 0).paint(0xd8a850).metal(0.3),
    // Furnace mouth
    box(0.86, 0.34, 0.2, 0.08, 3).paint(0x1a100c).mat(0, 0.2, 0.9).move(0, 0.3, 0.92),
    box(0.74, 0.24, 0.1, 0.05).paint(0xff6a1e).glow(2.6).move(0, 0.3, 0.97),
    [-2, -1, 0, 1, 2].map((i) => worn(box(0.05, 0.36, 0.08, 0.02), IRON).move(i * 0.165, 0.3, 1.04)),
    [-1, 1].map((s) => join(worn(cyl(0.16, 0.13, 0.62, 16), IRON, 0.5).rot(-0.2, 0, -s * 0.16).move(s * 0.4, 1.02, -0.34), worn(torus(0.145, 0.03, 18, 7), BRASS).rot(Math.PI / 2 - 0.2, 0, -s * 0.16).move(s * 0.45, 1.31, -0.4), cyl(0.11, 0.11, 0.02, 14).paint(0xff7a28).glow(2).move(s * 0.45, 1.32, -0.4))),
    [-1, 1].map((s) => join(strut([[s * 0.3, 0.72, 0.6], [s * 0.38, 1.0, 0.78], [s * 0.36, 1.1, 0.9]], 0.05), lens(0.13).move(s * 0.36, 1.12, 0.95))),
    worn(gear(0.34, 14, 0.1), BRASS, 0.25).rot(Math.PI / 2, 0, 0).move(0, 0.94, -0.05),
  );
  const leg = (s, z, a) => join(
    strut([[s * 0.8, 0.12, z], [s * 1.35, 0.6, z * 1.35], [s * 1.62, 0.1, z * 1.7], [s * 1.7, -0.52, z * 1.85]], [0.12, 0.045]),
    joint(s * 1.35, 0.6, z * 1.35, 0.15), worn(cone(0.09, 0.3, 8), BRASS).rot(Math.PI, 0, 0).move(s * 1.7, -0.45, z * 1.85),
  );
  const claw = (s) => join(
    strut([[0, 0, 0], [s * 0.36, 0.14, 0.3], [s * 0.2, 0, 0.74]], [0.13, 0.1]), joint(s * 0.36, 0.14, 0.3, 0.15),
    // Excavator bucket
    worn(torus(0.26, 0.09, 18, 8, Math.PI * 1.15), RUST, 0.5).rot(0, Math.PI / 2, 0).scale(1.7, 1, 1).rot(0.7, 0, 0).move(s * 0.16, -0.05, 1.02),
    [-1, 0, 1].map((i) => worn(cone(0.05, 0.22, 6), BRASS).rot(2.2, 0, 0).move(s * 0.16 + i * 0.13, -0.24, 1.24)),
  );
  return {
    h: 2.4,
    parts: {
      body: { shape: hull, at: [0, 0.72, 0] },
      legsA: { shape: join(leg(1, 0.42), leg(-1, 0), leg(1, -0.42)), at: [0, 0, 0], parent: "body" },
      legsB: { shape: join(leg(-1, 0.42), leg(1, 0), leg(-1, -0.42)), at: [0, 0, 0], parent: "body" },
      clawL: { shape: claw(1), at: [0.72, 0.2, 0.6], parent: "body" },
      clawR: { shape: claw(-1), at: [-0.72, 0.2, 0.6], parent: "body" },
    },
  };
}

function bell() {
  const shell = join(
    worn(lathe([[0.02, 1.5], [0.3, 1.46], [0.52, 1.28], [0.6, 0.9], [0.7, 0.45], [0.98, 0.08], [1.02, 0], [0.94, 0.0], [0.62, 0.44], [0.52, 0.9], [0.44, 1.2], [0.02, 1.34]], 40), VERD, 0.42, 0.36),
    [[0.985, 0.07], [0.7, 0.46], [0.585, 1.0]].map(([r, y]) => worn(torus(r, 0.035, 44, 7), BRASS).rot(Math.PI / 2, 0, 0).move(0, y, 0)),
    // Runes on the waist and glowing cracks
    [...Array(12)].map((_, i) => box(0.05, 0.16 + (i % 3) * 0.04, 0.03, 0.01).paint(0x9fffe0).glow(1.8).move(0, 0.7, 0.655).rot(0, i * 0.5236, 0)),
    [0.5, 2.7, 4.4].map((a) => tube([[0.02, 1.2, 0.545], [-0.05, 0.98, 0.6], [0.04, 0.8, 0.63], [-0.03, 0.56, 0.69], [0.05, 0.3, 0.83]], 0.018, { seg: 16, sides: 5 }).paint(0x9fffe0).glow(2.4).rot(0, a, 0)),
    worn(torus(0.16, 0.05, 20, 8), IRON).move(0, 1.64, 0),
  );
  const hand = (s) => join([...Array(7)].map((_, i) => worn(torus(0.075, 0.02, 12, 5).scale(1, 1.4, 1), IRON).rot(0, i % 2 ? Math.PI / 2 : 0, 0).move(s * Math.sin(i * 0.3) * 0.2, -i * 0.15, 0)), join(worn(sphere(0.13, 12), BRASS), [-1, 0, 1].map((k) => worn(tube([[k * 0.06, -0.06, 0.04], [k * 0.12, -0.24, 0.1], [k * 0.08, -0.36, 0.02]], [0.04, 0.015], { seg: 8, sides: 6 }), IRON))).move(s * 0.2, -1.12, 0));
  return {
    h: 2.9,
    parts: {
      body: { shape: shell, at: [0, 0.7, 0] },
      eye: { shape: join(sphere(0.3, 22).paint(0x9fffe0).glow(1.5), sphere(0.15, 14).paint(0x08201c).mat(0, 0, 0.2).move(0, -0.05, 0.2), torus(0.36, 0.04, 28, 7).paint(0x34363d).metal(0.4)), at: [0, 0.16, 0], parent: "body" },
      handL: { shape: hand(1), at: [0.95, 0.12, 0], parent: "body" },
      handR: { shape: hand(-1), at: [-0.95, 0.12, 0], parent: "body" },
      chimes: { shape: join([...Array(8)].map((_, i) => worn(lathe([[0.01, 0.2], [0.06, 0.17], [0.075, 0.06], [0.12, 0]], 12), BRASS).move(1.35, 0, 0).rot(0, i * 0.785, 0))), at: [0, 0.95, 0], parent: "body" },
    },
  };
}

function sun() {
  const core = join(
    sphere(0.55, 40).paint((p, n, c) => {
      const v = fbm2(p.x * 5 + p.z * 4 + 30, p.y * 5 + p.z * 2 + 30, 2);
      const crack = Math.abs(fbm2(p.x * 3.4 + 90, p.y * 3.4 + p.z * 3.4 + 90, 6) - 0.5);
      c.setRGB(1, 0.2 + v * 0.3, 0.02 + v * 0.05);
      if (crack > 0.07) c.setRGB(0.32, 0.12, 0.06).multiplyScalar(0.6 + v);
    }).mat(1.5, 0.1, 0.7),
    [0, 1, 2, 3, 4, 5].map((i) => worn(box(0.3, 0.22, 0.05, 0.03), IRON, 0.5).move(0, 0, 0.54).rot((i % 3 - 1) * 0.7, i * 1.05, 0)),
  );
  const ring = (r, teeth, tone, w) => join(
    worn(gear(r, teeth, w, { hole: 0.84, tooth: 0.07, bevel: 0.012 }), tone, 0.4),
    [...Array(8)].map((_, i) => box(0.12, 0.03, w * 1.25, 0.01).paint(0xffa03a).glow(1.8).move(r * 0.88, 0, 0).rot(0, 0, i * 0.785)),
  );
  return {
    h: 3.3,
    parts: {
      body: { shape: core, at: [0, 1.6, 0] },
      eye: { shape: join(lens(0.2, 0xfff0b0), [-1, 1].map((s) => worn(box(0.52, 0.09, 0.1, 0.03), IRON).rot(0, 0, s * 0.2).move(0, s * 0.22, 0.02))), at: [0, 0, 0.56], parent: "body" },
      ringA: { shape: ring(0.95, 26, RUST, 0.1), parent: "body" },
      ringB: { shape: ring(1.22, 32, BRASS, 0.09), parent: "body" },
      ringC: { shape: ring(1.5, 40, IRON, 0.08), parent: "body" },
      spikes: { shape: join([...Array(10)].map((_, i) => worn(cone(0.09, 0.5 + (i % 2) * 0.25, 7), i % 2 ? BRASS : RUST).move(0, 1.86, 0).rot(0, 0, i * 0.628))), parent: "body" },
    },
  };
}

export const foeModels = { scuttler, springer, kettle, moth, saw, mender, brood, magnet, dredger, bell, sun };
