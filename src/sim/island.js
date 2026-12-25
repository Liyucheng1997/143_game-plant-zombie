import { DIRS, STEP_H, hexKey, toWorld, hexDist, makeRng, noise2, fbm2 } from "./hex.js";

// Tile kinds: "land", "water" (shallow, walkable, no planting except Tidepipe),
// "ley" (land with a damage bonus). `ob` marks scenery that blocks a tile until cleared.
export function buildIsland(def, seed) {
  const rng = makeRng(seed * 7919 + 13);
  const R = def.radius;
  const tiles = [];
  const index = new Map();
  const heartPos = { q: -Math.floor(R * 0.5) + 1, r: Math.floor(R * 0.12) };
  for (let q = -R - 1; q <= R + 1; q++)
    for (let r = -R - 1; r <= R + 1; r++) {
      const d = hexDist({ q, r }, { q: 0, r: 0 });
      const { x, z } = toWorld(q, r);
      const wobble = (noise2(x * 0.35 + 9, z * 0.35 + 4, seed) - 0.5) * 3.4;
      if (d + wobble > R + 0.35) continue;
      index.set(hexKey(q, r), tiles.length);
      tiles.push({ i: tiles.length, q, r, x, z, h: 0, kind: "land", ob: null, w: 0, nb: null, keep: false });
    }
  const link = () => {
    for (const t of tiles)
      t.nb = DIRS.map(([dq, dr]) => index.get(hexKey(t.q + dq, t.r + dr)) ?? -1);
  };
  link();
  // Drop anything not connected to the heart so no stray tiles float alone.
  let heart = index.get(hexKey(heartPos.q, heartPos.r));
  const seen = flood(tiles, heart);
  const kept = tiles.filter((t) => seen.has(t.i));
  tiles.length = 0;
  index.clear();
  for (const t of kept) {
    t.i = tiles.length;
    index.set(hexKey(t.q, t.r), t.i);
    tiles.push(t);
  }
  link();
  heart = index.get(hexKey(heartPos.q, heartPos.r));
  const H = tiles[heart];

  // Terrain: smooth noise quantised to terraces, plus shallow pools.
  for (const t of tiles) {
    const n = fbm2(t.x * 0.17 + 31, t.z * 0.17 + 17, seed + 3);
    t.h = Math.max(0, Math.min(3, Math.floor((n - 0.3) * 6.2 * def.relief)));
    if (t !== H && noise2(t.x * 0.24 + 80, t.z * 0.24 + 5, seed + 21) < def.water) {
      t.kind = "water";
      t.h = 0;
    }
  }
  for (const i of [heart, ...H.nb]) {
    if (i < 0) continue;
    tiles[i].kind = "land";
    tiles[i].h = 1;
    tiles[i].keep = true;
  }

  // Gates sit on the rim opposite the heart, spread apart.
  const rim = tiles.filter((t) => t.nb.includes(-1) && hexDist(t, H) >= R * 0.95);
  const gates = [];
  const spread = def.gates === 1 ? [0] : def.gates === 2 ? [-0.62, 0.62] : [-1.05, 0, 1.05];
  const away = Math.atan2(-H.z, -H.x) + rng.range(-0.15, 0.15);
  for (const a of spread) {
    const dir = away + a;
    const best = rim
      .filter((t) => gates.every((g) => hexDist(t, tiles[g]) > 3))
      .sort((p, q) => score(q) - score(p))[0];
    function score(t) {
      const dx = t.x - H.x;
      const dz = t.z - H.z;
      const len = Math.hypot(dx, dz);
      return Math.cos(Math.atan2(dz, dx) - dir) * 10 + len * 0.18;
    }
    if (best) gates.push(best.i);
  }
  for (const g of gates) {
    tiles[g].kind = "land";
    tiles[g].h = 1;
    tiles[g].keep = true;
  }

  // Guarantee one gentle natural route per gate.
  for (const g of gates) carve(tiles, g, heart);

  // Scenery on tiles off the natural routes.
  const onRoute = new Set();
  for (const g of gates) for (const i of route(tiles, g, heart)) onRoute.add(i);
  const free = rng.shuffle(tiles.filter((t) => t.kind === "land" && !t.keep && !onRoute.has(t.i)));
  const obCount = Math.round(tiles.length * 0.13);
  for (const t of free.slice(0, obCount)) t.ob = rng() < 0.68 ? "tree" : "rock";
  for (const t of free.slice(obCount, obCount + 3 + Math.floor(R / 3))) t.ley = true;

  return { tiles, index, heart, gates, def, seed };
}

function flood(tiles, start) {
  const seen = new Set([start]);
  const stack = [start];
  while (stack.length)
    for (const n of tiles[stack.pop()].nb)
      if (n >= 0 && !seen.has(n)) {
        seen.add(n);
        stack.push(n);
      }
  return seen;
}

function carve(tiles, from, to) {
  // Dijkstra that dislikes cliffs, then smooth the heights along the result.
  const cost = (a, b) => 1 + Math.max(0, Math.abs(a.h - b.h) - 1) * 4 + (b.kind === "water" ? 0.6 : 0);
  const path = dijkstraPath(tiles, from, to, cost);
  for (let pass = 0; pass < 4; pass++)
    for (let i = 1; i < path.length; i++) {
      const a = tiles[path[i - 1]];
      const b = tiles[path[i]];
      if (b.h > a.h + 1) (b.keep ? a : b).h += b.keep ? 1 : a.h + 1 - b.h;
      if (a.h > b.h + 1) (a.keep ? b : a).h += a.keep ? 1 : b.h + 1 - a.h;
      for (const t of [a, b]) if (t.h > 0 && t.kind === "water") t.kind = "land";
    }
}
function route(tiles, from, to) {
  return dijkstraPath(tiles, from, to, (a, b) =>
    Math.abs(a.h - b.h) > 1 ? 60 : 1 + (b.h > a.h ? 0.5 : 0) + (b.kind === "water" ? 0.4 : 0));
}
function dijkstraPath(tiles, from, to, cost) {
  const dist = new Float64Array(tiles.length).fill(Infinity);
  const prev = new Int32Array(tiles.length).fill(-1);
  const open = new Set([from]);
  dist[from] = 0;
  while (open.size) {
    let best = -1;
    for (const i of open) if (best < 0 || dist[i] < dist[best]) best = i;
    open.delete(best);
    if (best === to) break;
    for (const n of tiles[best].nb) {
      if (n < 0) continue;
      const d = dist[best] + cost(tiles[best], tiles[n]);
      if (d < dist[n]) {
        dist[n] = d;
        prev[n] = best;
        open.add(n);
      }
    }
  }
  const out = [];
  for (let i = to; i >= 0; i = prev[i]) out.push(i);
  return out.reverse();
}

// Distance-to-heart field. `leap` ignores cliffs (Springers).
// `block` is an extra tile treated as occupied, `lift` = {i, h} previews terraforming.
export function flowField(island, { leap = false, block = -1, lift = null } = {}) {
  const { tiles, heart } = island;
  const N = tiles.length;
  const dist = new Float64Array(N).fill(Infinity);
  const next = new Int32Array(N).fill(-1);
  const height = (i) => (lift && lift.i === i ? lift.h : tiles[i].h);
  // Binary heap keyed by distance.
  const heap = [heart];
  dist[heart] = 0;
  const push = (i) => {
    heap.push(i);
    let c = heap.length - 1;
    while (c > 0) {
      const p = (c - 1) >> 1;
      if (dist[heap[p]] <= dist[heap[c]]) break;
      [heap[p], heap[c]] = [heap[c], heap[p]];
      c = p;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let p = 0;
      for (;;) {
        let c = p * 2 + 1;
        if (c >= heap.length) break;
        if (c + 1 < heap.length && dist[heap[c + 1]] < dist[heap[c]]) c++;
        if (dist[heap[p]] <= dist[heap[c]]) break;
        [heap[p], heap[c]] = [heap[c], heap[p]];
        p = c;
      }
    }
    return top;
  };
  const done = new Uint8Array(N);
  while (heap.length) {
    const i = pop();
    if (done[i]) continue;
    done[i] = 1;
    const t = tiles[i];
    for (const n of t.nb) {
      if (n < 0 || done[n]) continue;
      const m = tiles[n];
      if (m.w || m.ob || n === block) continue;
      const climb = height(i) - height(n); // the foe walks n -> i
      if (!leap && Math.abs(climb) > 1) continue;
      const step = 1 + (climb > 0 ? 0.5 : 0) + (t.kind === "water" ? 0.4 : 0);
      if (dist[i] + step < dist[n] - 1e-9) {
        dist[n] = dist[i] + step;
        next[n] = i;
        push(n);
      }
    }
  }
  return { dist, next };
}
export const tileTop = (t) => t.h * STEP_H - (t.kind === "water" ? 0.2 : 0);
