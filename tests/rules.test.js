import test from "node:test";
import assert from "node:assert/strict";
import { World } from "../src/sim/world.js";
import { buildIsland, flowField } from "../src/sim/island.js";
import { ISLES, ENDLESS, WARDENS, WARDEN_KEYS, FOES, RELICS } from "../src/sim/data.js";
import { planNight } from "../src/sim/waves.js";
import { freshProgress, sanitizeProgress, recordWin, wardenTier, isleOpen } from "../src/sim/progress.js";
import { playBot, routeTiles } from "./bot.mjs";

const open = (isle = ISLES[0], opts = {}) => {
  const w = new World(isle, opts);
  w.dew = 1e6;
  return w;
};
const flat = (w) => w.tiles.filter((t) => t.kind === "land" && !t.ob && !t.w && !t.keep);
const night = (w, plan = []) => {
  w.plan = plan;
  w.startNight();
  w.plan = [{ t: 1e9, type: "scuttler", gate: 0 }]; // keep the night open for the test
};
const run = (w, seconds) => { for (let i = 0; i < seconds * 60 && w.phase === "night"; i++) w.step(1 / 60); };

test("every generated island is connected and gives each gate a walkable route", () => {
  for (const def of [...ISLES, ENDLESS])
    for (let seed = 1; seed <= 60; seed++) {
      const isle = buildIsland(def, seed);
      assert.equal(isle.gates.length, def.gates, `${def.id} seed ${seed} gates`);
      const { dist } = flowField(isle);
      for (const g of isle.gates) assert.ok(Number.isFinite(dist[g]) && dist[g] >= 5, `${def.id} seed ${seed} route`);
      for (const t of isle.tiles) assert.ok(t.h >= 0 && t.h <= 4 && (t.kind !== "water" || t.h === 0));
    }
});

test("the last route can never be sealed by planting or terraforming", () => {
  const w = open(ISLES[1]);
  let refused = 0;
  for (const t of [...w.tiles, ...w.tiles]) {
    const r = t.i % 2 ? w.place("stone", t) : w.terraform(t, 1);
    if (r.why === "不能完全堵死道路") refused++;
    for (const g of w.island.gates) assert.ok(Number.isFinite(w.walk.dist[g]));
  }
  assert.ok(refused > 0, "the check was exercised");
});

test("raising a tile two steps reroutes walkers but not leapers", () => {
  const w = open();
  const before = w.walk.dist[w.island.gates[0]];
  const leap = w.leap.dist[w.island.gates[0]];
  const wall = routeTiles(w).filter((t) => !t.keep)[3];
  const own = wall.h;
  while (Math.min(...wall.nb.filter((n) => n >= 0).map((n) => Math.abs(w.tiles[n].h - wall.h))) < 2 && wall.h < 4) assert.ok(w.terraform(wall, 1).ok);
  assert.ok(wall.h > own);
  assert.ok(!routeTiles(w).includes(wall));
  assert.ok(w.walk.dist[w.island.gates[0]] >= before);
  assert.ok(w.leap.dist[w.island.gates[0]] <= leap + 1);
});

test("planting rules: cost, repeats, water, obstacles", () => {
  const w = new World(ISLES[1]);
  const land = flat(w).find((t) => w.canPlace("thorn", t).ok);
  const cost = w.costOf("thorn");
  const dew = w.dew;
  assert.ok(w.place("thorn", land).ok);
  assert.equal(w.dew, dew - cost);
  assert.ok(w.costOf("thorn") > cost, "repeats cost more");
  assert.equal(w.costOf("dew"), WARDENS.dew.cost);
  assert.equal(w.place("thorn", land).ok, false);
  w.dew = 1e6;
  const pool = w.tiles.find((t) => t.kind === "water" && w.canPlace("tide", t).ok);
  assert.equal(w.canPlace("thorn", pool).ok, false);
  assert.ok(w.place("tide", pool).ok);
  const ob = w.tiles.find((t) => t.ob);
  assert.equal(w.canPlace("thorn", ob).ok, false);
  assert.ok(w.clear(ob).ok);
  w.dew = 3;
  assert.equal(w.canPlace("thorn", flat(w)[0]).why, "露光不足");
});

test("all seven elemental reactions fire from their recipes", () => {
  const cases = { freeze: ["water", "frost"], shock: ["water", "volt"], steam: ["fire", "water"], melt: ["frost", "fire"], sporeburst: ["spore", "fire"], spread: ["fire", "wind"] };
  for (const [id, [a, b]] of Object.entries(cases)) {
    const w = open();
    night(w);
    const f = w.spawn("kettle", w.island.gates[0]);
    f.hp = f.maxHp = 1e5;
    const o = w.spawn("kettle", w.island.gates[0]);
    o.hp = o.maxHp = 1e5;
    if (id === "shock") w.damage(o, 1, "water", null);
    w.damage(f, 10, a, null);
    const before = o.hp;
    w.damage(f, 10, b, null);
    assert.equal(w.stats.reactions[id], 1, id);
    if (id === "shock" || id === "sporeburst") assert.ok(o.hp < before, id + " reaches neighbours");
    if (id === "freeze") {
      assert.ok(f.frozen > 1);
      w.damage(f, 10, "heavy", null);
      assert.equal(w.stats.reactions.shatter, 1);
      assert.equal(f.frozen, 0);
      w.damage(f, 1, "water", null);
      w.damage(f, 1, "frost", null);
      assert.equal(f.frozen, 0, "no permanent freeze");
    }
    if (id === "spread") assert.ok(o.burn > 0);
  }
});

test("every warden and both evolutions work at every level", () => {
  for (const kind of WARDEN_KEYS)
    for (const branch of [0, 1]) {
      const w = open(ISLES[0], { seed: 5 });
      const route = routeTiles(w);
      const spot = flat(w).filter((t) => !route.includes(t) && w.canPlace(kind, t).ok).sort((a, b) => near(a) - near(b))[0];
      function near(t) { return Math.min(...route.slice(3, -3).map((r) => Math.hypot(r.x - t.x, r.z - t.z))); }
      const { w: unit } = w.place(kind, spot);
      const base = unit.maxHp;
      assert.ok(w.upgrade(unit).ok && w.upgrade(unit, branch).ok);
      assert.equal(w.upgrade(unit).ok, false);
      assert.ok(unit.maxHp > base);
      night(w);
      const dew = w.dew;
      for (let i = 0; i < 6; i++) w.spawn("kettle", w.island.gates[0]);
      run(w, 30);
      if (kind === "dew") assert.ok(w.dew > dew);
      else assert.ok(unit.dealt > 0, `${kind} evo ${branch} dealt no damage`);
      assert.ok(w.foes.every((f) => Number.isFinite(f.x + f.z + f.hp)));
    }
});

test("each foe reaches the heart when undefended, and costs what it says", () => {
  for (const type of Object.keys(FOES)) {
    const w = open();
    night(w);
    w.heart = w.heartMax = 1000;
    w.spawn(type, w.island.gates[0]);
    run(w, 120);
    assert.equal(1000 - w.heart, FOES[type].toll, type);
    assert.equal(w.foes.length, 0);
  }
});

test("spells respect phase and cooldown", () => {
  const w = open();
  assert.equal(w.cast("star", 0, 0).ok, false);
  night(w);
  const f = w.spawn("kettle", w.island.gates[0]);
  assert.ok(w.cast("star", f.x, f.z).ok);
  assert.equal(w.cast("star", f.x, f.z).ok, false);
  assert.ok(w.cast("rain", f.x, f.z).ok);
  assert.ok(w.cast("lull").ok);
  run(w, 1.4);
  assert.ok(f.hp < f.maxHp && f.wet > 0);
});

test("relics are unique, apply once, and are only offered at dawn", () => {
  for (const id of Object.keys(RELICS)) {
    const w = open();
    assert.equal(w.pickRelic(id), false);
    w.phase = "dawn";
    w.offer = [id];
    assert.ok(w.pickRelic(id));
    assert.equal(w.phase, "day");
    for (const [k, v] of Object.entries(RELICS[id].add)) assert.equal(w.mods[k], v, id + "." + k);
    assert.ok(Object.values(w.mods).every(Number.isFinite));
  }
});

test("wave plans are deterministic, introduce bosses on schedule, and grow", () => {
  for (const def of ISLES) {
    for (let n = 1; n <= def.nights; n++) {
      const a = planNight(def, n, def.seed, def.gates);
      assert.deepEqual(a, planNight(def, n, def.seed, def.gates));
      assert.equal(a.find((s) => s.boss)?.type, def.boss[n]);
      for (const s of a) assert.ok(FOES[s.type] && s.gate < def.gates && s.t >= 0);
    }
    assert.ok(planNight(def, 3, def.seed, def.gates).length > planNight(def, 1, def.seed, def.gates).length);
  }
});

test("saved progress is validated and unlocks follow consecutive wins", () => {
  for (const bad of [null, 5, "x", [], { stars: { moss: 9 } }, { stars: { tide: 3 } }, { difficulty: "constructor" }]) assert.deepEqual(sanitizeProgress(bad), freshProgress());
  let p = recordWin(freshProgress(), "moss", 2);
  assert.equal(wardenTier(p), 2);
  assert.ok(isleOpen(p, 1) && !isleOpen(p, 2));
  p = recordWin(p, "moss", 1);
  assert.equal(p.stars.moss, 2, "best stars are kept");
});

test("a mixed garden clears the first three isles on normal", () => {
  ISLES.slice(0, 3).forEach((def, i) => assert.equal(playBot(def, { unlocked: i + 1 }).phase, "won", def.id));
});
