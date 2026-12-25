// A plain greedy player used to check balance without rendering anything.
import { World } from "../src/sim/world.js";
import { WARDENS } from "../src/sim/data.js";
import { flowField } from "../src/sim/island.js";

const hyp = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export function routeTiles(world) {
  const { next } = flowField(world.island);
  const out = [];
  for (const g of world.island.gates) for (let i = g, n = 0; i >= 0 && n < 200; i = next[i], n++) out.push(world.tiles[i]);
  return out;
}
function bestTile(world, kind) {
  const route = routeTiles(world);
  const range = WARDENS[kind].range;
  let best = null;
  let top = -1;
  for (const t of world.tiles) {
    if (t.w || t.ob || (t.kind === "water" && kind !== "tide")) continue;
    let s = 0;
    for (const p of route) {
      const d = hyp(p, t);
      if (d < range) s += 1 + Math.max(0, 1 - world.walk.dist[p.i] / 14) * 0.6;
    }
    for (const w of world.wardens) if (hyp(w, t) < 2) s *= 1.04;
    s *= 1 + t.h * 0.05 + (t.ley ? 0.25 : 0);
    if (route.includes(t)) s *= kind === "stone" ? 1 : 0.35;
    if (s > top && world.canPlace(kind, t).ok) {
      top = s;
      best = t;
    }
  }
  return best;
}
const ORDER = ["thorn", "thorn", "dew", "tide", "thorn", "volt", "frost", "cinder", "dew", "spore", "volt", "tide", "dawn", "stone", "gale", "cinder", "spore", "dawn"];
export function playBot(def, { seed, difficulty = "normal", unlocked = 99, maxNights = 99, elements = true, log = false } = {}) {
  const world = new World(def, { seed, difficulty, unlocked });
  const order = ORDER.filter((k) => world.kinds.includes(k) && (elements || ["thorn", "dew"].includes(k)));
  let at = 0;
  const spend = () => {
    for (let guard = 0; guard < 40; guard++) {
      const kind = order[at % order.length];
      const upgradable = world.wardens.filter((w) => w.level < 3 && w.kind !== "stone").sort((a, b) => world.upgradeCost(a) - world.upgradeCost(b))[0];
      if (world.wardens.length >= 7 + world.night && upgradable) {
        if (world.dew < world.upgradeCost(upgradable)) return;
        world.upgrade(upgradable, upgradable.id % 2);
        continue;
      }
      if (world.dew < world.costOf(kind)) return;
      const tile = bestTile(world, kind);
      at++;
      if (tile) world.place(kind, tile);
    }
  };
  const history = [];
  while (!["won", "lost"].includes(world.phase) && world.night <= maxNights) {
    if (world.phase === "day") {
      spend();
      world.startNight();
    } else if (world.phase === "dawn") {
      history.push({ night: world.night, heart: world.heart, t: Math.round(world.nightTime), w: world.wardens.length });
      world.pickRelic(world.offer[0]);
    } else {
      world.step(1 / 30);
      if (Math.floor(world.nightTime * 30) % 60 === 0) {
        spend();
        const f = world.foes.filter((o) => !o.fly).sort((a, b) => world.remaining(a) - world.remaining(b))[0];
        if (f && world.foes.length > 5) {
          world.cast("rain", f.x, f.z);
          world.cast("star", f.x, f.z);
        }
      }
      if (world.nightTime > 400) throw new Error(`night never ends: ${world.foes.map((f) => f.type + "@" + f.tile + ">" + f.to)}`);
    }
    world.drain();
  }
  if (log) console.log(def.id, difficulty, "seed", world.seed, world.phase, "night", world.night, "heart", world.heart, JSON.stringify(history.map((h) => [h.heart, h.t, h.w])), JSON.stringify(world.stats.reactions));
  return world;
}
