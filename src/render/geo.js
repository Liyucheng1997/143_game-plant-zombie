import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { fbm2 } from "../sim/hex.js";

// Procedural modelling kit. Every Shape carries position, normal, colour and
// aMat = (emissive, metalness, roughness), so whole creatures share one material
// and one instanced draw call per moving part.

const V = THREE.Vector3;
const tmpC = new THREE.Color();
const toC = (c) => (c instanceof THREE.Color ? c : new THREE.Color(c));

export class Shape {
  constructor(geometry, { smooth = true } = {}) {
    let g = geometry;
    for (const name of Object.keys(g.attributes)) if (!["position", "normal", "color", "aMat"].includes(name)) g.deleteAttribute(name);
    if (!smooth && g.index) g = g.toNonIndexed();
    if (!smooth) g.computeVertexNormals();
    if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
    if (!g.attributes.normal) g.computeVertexNormals();
    const n = g.attributes.position.count;
    if (!g.attributes.color) g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
    if (!g.attributes.aMat) {
      const m = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) m.set([0, 0, 0.62], i * 3);
      g.setAttribute("aMat", new THREE.BufferAttribute(m, 3));
    }
    this.g = g;
  }
  clone() {
    return new Shape(this.g.clone());
  }
  move(x = 0, y = 0, z = 0) {
    this.g.translate(x, y, z);
    return this;
  }
  // Applied about X first, then Y, then Z.
  rot(x = 0, y = 0, z = 0) {
    this.g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(x, y, z, "ZYX")));
    return this;
  }
  scale(x, y = x, z = x) {
    this.g.scale(x, y, z);
    return this;
  }
  // Paint with a flat colour or fn(position, normal, colour) -> void.
  paint(c) {
    const { position: p, normal: n, color: a } = this.g.attributes;
    const pv = new V();
    const nv = new V();
    const flat = typeof c === "function" ? null : toC(c);
    for (let i = 0; i < p.count; i++) {
      if (flat) tmpC.copy(flat);
      else c(pv.fromBufferAttribute(p, i), nv.fromBufferAttribute(n, i), tmpC.setRGB(1, 1, 1));
      a.setXYZ(i, tmpC.r, tmpC.g, tmpC.b);
    }
    return this;
  }
  // Vertical gradient between two colours over y0..y1 with soft mottling.
  grad(c0, c1, y0, y1, mottle = 0.08) {
    const a = toC(c0);
    const b = toC(c1);
    return this.paint((p, n, c) => {
      const t = THREE.MathUtils.smoothstep(p.y, y0, y1);
      c.copy(a).lerp(b, t).multiplyScalar(1 - mottle + mottle * 2 * fbm2(p.x * 5 + p.z * 3 + 40, p.y * 5 + 40, 5));
    });
  }
  mat(emissive = 0, metal = 0, rough = 0.62) {
    const a = this.g.attributes.aMat;
    for (let i = 0; i < a.count; i++) a.setXYZ(i, emissive, metal, rough);
    return this;
  }
  glow(e = 1, rough = 0.4) {
    return this.mat(e, 0, rough);
  }
  metal(rough = 0.38, m = 0.85) {
    return this.mat(0, m, rough);
  }
  // Free deformation: fn(position) mutates in place, normals are rebuilt.
  warp(fn) {
    const p = this.g.attributes.position;
    const v = new V();
    for (let i = 0; i < p.count; i++) {
      fn(v.fromBufferAttribute(p, i));
      p.setXYZ(i, v.x, v.y, v.z);
    }
    this.g.computeVertexNormals();
    return this;
  }
  rough(amount, freq = 3, seed = 0) {
    const p = this.g.attributes.position;
    const n = this.g.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const d = (fbm2(x * freq + z * freq * 0.7 + 50, y * freq + z * freq * 0.3 + 50, seed) - 0.5) * 2 * amount;
      p.setXYZ(i, x + n.getX(i) * d, y + n.getY(i) * d, z + n.getZ(i) * d);
    }
    this.g.computeVertexNormals();
    return this;
  }
  // Copies around the Y axis.
  ring(count, radius = 0, fn) {
    const out = [];
    for (let i = 0; i < count; i++) {
      const s = this.clone().move(radius, 0, 0);
      if (fn) fn(s, i);
      out.push(s.rot(0, (-i / count) * Math.PI * 2, 0));
    }
    return join(...out);
  }
}
export function join(...shapes) {
  const list = shapes.flat(3).filter(Boolean);
  return new Shape(mergeGeometries(list.map((s) => s.g)));
}

export const sphere = (r = 1, d = 20) => new Shape(new THREE.SphereGeometry(r, d, Math.max(6, Math.round(d * 0.7))));
export const box = (x, y, z, bevel = 0.04, seg = 2) => new Shape(new RoundedBoxGeometry(x, y, z, seg, Math.min(bevel, x / 2.01, y / 2.01, z / 2.01)));
export const cyl = (r0, r1, h, d = 18, open = false) => new Shape(new THREE.CylinderGeometry(r1, r0, h, d, 1, open));
export const cone = (r, h, d = 14) => new Shape(new THREE.ConeGeometry(r, h, d, 3));
export const torus = (r, t, d = 28, s = 9, arc = Math.PI * 2) => new Shape(new THREE.TorusGeometry(r, t, s, d, arc));
export const capsule = (r, h, d = 12) => new Shape(new THREE.CapsuleGeometry(r, h, 5, d));
// Profiles may be written in either direction; normals always end up facing out.
export const lathe = (points, d = 24) => {
  let area = 0;
  points.forEach(([x, y], i) => {
    const [x2, y2] = points[(i + 1) % points.length];
    area += x * y2 - x2 * y;
  });
  const list = area < 0 ? [...points].reverse() : points;
  return new Shape(new THREE.LatheGeometry(list.map(([x, y]) => new THREE.Vector2(x, y)), d));
};
export const crystal = (r, h, sides = 6) =>
  new Shape(
    new THREE.LatheGeometry([[0, 0], [r * 0.62, h * 0.06], [r, h * 0.42], [r * 0.72, h * 0.74], [0, h]].map(([x, y]) => new THREE.Vector2(x, y)), sides),
    { smooth: false },
  );
export const rock = (r, seed = 1, detail = 1) => {
  const g = mergeVertices(new THREE.IcosahedronGeometry(r, detail).deleteAttribute("uv").deleteAttribute("normal"));
  const s = new Shape(g).rough(r * 0.42, 1.3 / r, seed);
  return new Shape(s.g, { smooth: false });
};

// Tube along a smooth curve with a radius profile: number, [r0, r1] or fn(t).
export function tube(points, radius = 0.05, { seg = 20, sides = 9, cap = true } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new V(...p)));
  const rad = typeof radius === "function" ? radius : Array.isArray(radius) ? (t) => radius[0] + (radius[1] - radius[0]) * t : () => radius;
  const frames = curve.computeFrenetFrames(seg, false);
  const pos = [];
  const idx = [];
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    const p = curve.getPointAt(t);
    const r = rad(t);
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * Math.PI * 2;
      const c = Math.cos(a) * r;
      const s = Math.sin(a) * r;
      const N = frames.normals[i];
      const B = frames.binormals[i];
      pos.push(p.x + N.x * c + B.x * s, p.y + N.y * c + B.y * s, p.z + N.z * c + B.z * s);
      if (i < seg) {
        const k = i * sides + j;
        const l = i * sides + ((j + 1) % sides);
        idx.push(k, l, k + sides, l, l + sides, k + sides);
      }
    }
  }
  if (cap)
    for (const [i, flip] of [[0, false], [seg, true]]) {
      const c = curve.getPointAt(i / seg);
      const at = pos.length / 3;
      pos.push(c.x, c.y, c.z);
      for (let j = 0; j < sides; j++) {
        const a = i * sides + j;
        const b = i * sides + ((j + 1) % sides);
        idx.push(...(flip ? [at, a, b] : [at, b, a]));
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const s = new Shape(g);
  s.curve = curve;
  return s;
}

// A leaf / petal: grows along +Y from the origin, faces +Z.
// curl bends it forward, cup folds the sides, wave ruffles the rim.
export function petal({ len = 1, wide = 0.4, tip = 0.35, curl = 0.4, cup = 0.25, wave = 0, thick = 0.018, base = 0.12, nu = 7, nv = 12 } = {}) {
  const pos = [];
  const idx = [];
  const prof = (v) => {
    const a = Math.sin(Math.PI * Math.min(1, v ** (0.55 + tip))) ** 0.8;
    return wide * Math.max(a, base * (1 - v));
  };
  const side = (sign) => {
    const off = pos.length / 3;
    for (let j = 0; j <= nv; j++) {
      const v = j / nv;
      const ang = curl * v * 1.6;
      const y = curl ? (Math.sin(ang) / (curl * 1.6)) * len : v * len;
      const z = curl ? ((1 - Math.cos(ang)) / (curl * 1.6)) * len : 0;
      const w = prof(v);
      for (let i = 0; i <= nu; i++) {
        const u = (i / nu) * 2 - 1;
        const fold = cup * u * u * w + wave * Math.sin(v * 16 + u * 2) * Math.abs(u) * w;
        const t = thick * (1 - u * u * 0.95) * (1 - v * 0.8) * sign;
        pos.push(u * w, y - Math.sin(ang) * (fold + t), z + Math.cos(ang) * (fold + t));
      }
    }
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const a = off + j * (nu + 1) + i;
        const b = a + 1;
        const c = a + nu + 1;
        const d = c + 1;
        if (sign > 0) idx.push(a, b, c, b, d, c);
        else idx.push(a, c, b, b, c, d);
      }
  };
  side(1);
  side(-1);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return new Shape(g);
}

// Spur gear lying in the XY plane, axis along Z.
export function gear(r = 0.3, teeth = 10, depth = 0.08, { hole = 0.35, tooth = 0.18, bevel = 0.01 } = {}) {
  const shape = new THREE.Shape();
  const n = teeth * 4;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const out = i % 4 === 1 || i % 4 === 2;
    const rr = out ? r : r * (1 - tooth);
    const x = Math.cos(a) * rr;
    const y = Math.sin(a) * rr;
    if (i) shape.lineTo(x, y);
    else shape.moveTo(x, y);
  }
  if (hole) {
    const h = new THREE.Path();
    h.absarc(0, 0, r * hole, 0, Math.PI * 2, true);
    shape.holes.push(h);
  }
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 14 });
  g.translate(0, 0, -depth / 2);
  return new Shape(g);
}
export const rivets = (count, radius, size = 0.02) => sphere(size, 7).ring(count, radius);

// ---- Signed-distance modelling ------------------------------------------
// Blobs melt into one another, giving bodies without visible seams.
// Each primitive: { d: fn(p) -> distance, c: colour, k: blend radius, e, m, r }

const q = new V();
export const S = {
  ball: (x, y, z, r, o = {}) => ({ d: (p) => Math.hypot(p.x - x, p.y - y, p.z - z) - r, ...o }),
  egg: (x, y, z, rx, ry, rz, o = {}) => ({
    d: (p) => {
      const a = (p.x - x) / rx, b = (p.y - y) / ry, c = (p.z - z) / rz;
      const k0 = Math.hypot(a, b, c);
      const k1 = Math.hypot(a / rx, b / ry, c / rz);
      return k1 < 1e-6 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
    },
    ...o,
  }),
  limb: (a, b, r0, r1 = r0, o = {}) => {
    const A = new V(...a);
    const D = new V(...b).sub(A);
    const L = D.lengthSq();
    return {
      d: (p) => {
        q.copy(p).sub(A);
        const t = Math.max(0, Math.min(1, q.dot(D) / L));
        return q.addScaledVector(D, -t).length() - (r0 + (r1 - r0) * t);
      },
      ...o,
    };
  },
  disc: (y, r, t, o = {}) => ({
    d: (p) => {
      const a = Math.hypot(p.x, p.z) - r + t;
      const b = Math.abs(p.y - y) - 0.001;
      return Math.min(Math.max(a, b), 0) + Math.hypot(Math.max(a, 0), Math.max(b, 0)) - t;
    },
    ...o,
  }),
  cut: (prim, k = 0.03) => ({ ...prim, cut: true, k }),
};

// Naive surface nets with smooth-min blending and blended colours.
export function sdf(prims, { res = 34, k = 0.09, bump = 0, bumpFreq = 4, pad = 0.08, bounds = null } = {}) {
  const list = prims.map((p) => ({ k, c: 0xffffff, e: 0, m: 0, r: 0.62, ...p }));
  for (const p of list) p.col = toC(p.c);
  const evalAt = (p) => {
    let d = 1e3;
    for (const s of list) {
      const v = s.d(p);
      if (s.cut) {
        const h = Math.max(s.k - Math.abs(d + v), 0) / s.k;
        d = Math.max(d, -v) + h * h * s.k * 0.25;
      } else if (d > 900) d = v;
      else {
        const h = Math.max(s.k - Math.abs(d - v), 0) / s.k;
        d = Math.min(d, v) - h * h * s.k * 0.25;
      }
    }
    if (bump && Math.abs(d) < 0.2) d += (fbm2(p.x * bumpFreq + p.z * bumpFreq * 0.6 + 60, p.y * bumpFreq + p.z * bumpFreq * 0.4 + 60, 3) - 0.5) * bump;
    return d;
  };
  const box3 = new THREE.Box3();
  if (bounds) box3.set(new V(...bounds[0]), new V(...bounds[1]));
  else {
    // Probe a coarse grid to find the solid region.
    const p = new V();
    for (let x = -1.6; x <= 1.6; x += 0.1) for (let y = -1.2; y <= 2.4; y += 0.1) for (let z = -1.6; z <= 1.6; z += 0.1)
      if (evalAt(p.set(x, y, z)) < 0.09) box3.expandByPoint(p);
    box3.expandByScalar(pad);
  }
  const size = box3.getSize(new V());
  const cell = Math.max(size.x, size.y, size.z) / res;
  const nx = Math.ceil(size.x / cell) + 1, ny = Math.ceil(size.y / cell) + 1, nz = Math.ceil(size.z / cell) + 1;
  const field = new Float32Array(nx * ny * nz);
  const at = (x, y, z) => x + nx * (y + ny * z);
  const p = new V();
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++)
    field[at(x, y, z)] = evalAt(p.set(box3.min.x + x * cell, box3.min.y + y * cell, box3.min.z + z * cell));
  const vert = new Int32Array(nx * ny * nz).fill(-1);
  const pos = [];
  const idx = [];
  const corner = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    const v = corner.map(([a, b, c]) => field[at(x + a, y + b, z + c)]);
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of edges) {
      if (v[a] < 0 === v[b] < 0) continue;
      const t = v[a] / (v[a] - v[b]);
      const A = corner[a], B = corner[b];
      sx += A[0] + (B[0] - A[0]) * t;
      sy += A[1] + (B[1] - A[1]) * t;
      sz += A[2] + (B[2] - A[2]) * t;
      n++;
    }
    if (!n) continue;
    vert[at(x, y, z)] = pos.length / 3;
    pos.push(box3.min.x + (x + sx / n) * cell, box3.min.y + (y + sy / n) * cell, box3.min.z + (z + sz / n) * cell);
  }
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) idx.push(a, c, b, a, d, c);
    else idx.push(a, b, c, a, c, d);
  };
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const s = field[at(x, y, z)] < 0;
    if (s !== field[at(x + 1, y, z)] < 0) quad(vert[at(x, y - 1, z - 1)], vert[at(x, y, z - 1)], vert[at(x, y, z)], vert[at(x, y - 1, z)], !s);
    if (s !== field[at(x, y + 1, z)] < 0) quad(vert[at(x - 1, y, z - 1)], vert[at(x - 1, y, z)], vert[at(x, y, z)], vert[at(x, y, z - 1)], !s);
    if (s !== field[at(x, y, z + 1)] < 0) quad(vert[at(x - 1, y - 1, z)], vert[at(x, y - 1, z)], vert[at(x, y, z)], vert[at(x - 1, y, z)], !s);
  }
  const count = pos.length / 3;
  const nor = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const mat = new Float32Array(count * 3);
  const e = cell * 0.6;
  const g3 = new V();
  for (let i = 0; i < count; i++) {
    p.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
    const d0 = evalAt(p);
    const { x, y, z } = p;
    g3.set(evalAt(p.set(x + e, y, z)) - d0, evalAt(p.set(x, y + e, z)) - d0, evalAt(p.set(x, y, z + e)) - d0).normalize();
    nor.set([g3.x, g3.y, g3.z], i * 3);
    p.set(x, y, z);
    let w = 0, r = 0, g = 0, b = 0, em = 0, me = 0, ro = 0;
    for (const s of list) {
      const f = Math.exp(-Math.abs(s.d(p)) / (s.cut ? 0.012 : 0.022)) + 1e-9;
      w += f; r += s.col.r * f; g += s.col.g * f; b += s.col.b * f; em += s.e * f; me += s.m * f; ro += s.r * f;
    }
    const shade = 0.93 + 0.14 * fbm2(x * 7 + z * 5 + 30, y * 7 + 30, 9);
    col.set([(r / w) * shade, (g / w) * shade, (b / w) * shade], i * 3);
    mat.set([em / w, me / w, ro / w], i * 3);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  out.setAttribute("color", new THREE.BufferAttribute(col, 3));
  out.setAttribute("aMat", new THREE.BufferAttribute(mat, 3));
  out.setIndex(idx);
  return new Shape(out);
}

// Glossy seed eyes with catchlights; faces +Z, centred between the eyes.
export function eyes(gap = 0.13, r = 0.05, { tall = 1.35, color = 0x16110f, spark = 0xffffff } = {}) {
  return join(
    [-1, 1].map((s) => [
      sphere(r, 14).scale(1, tall, 0.55).paint(color).mat(0, 0.1, 0.12).move(s * gap, 0, 0),
      sphere(r * 0.34, 8).paint(spark).glow(0.9).move(s * gap - r * 0.28, r * 0.5, r * 0.48),
      sphere(r * 0.17, 6).paint(spark).glow(0.6).move(s * gap + r * 0.3, -r * 0.45, r * 0.5),
    ]),
  );
}
