import { WARDENS, WARDEN_KEYS, FOES, RELICS, SPELLS, LEVEL_POWER, LEVEL_HP, DIFFICULTIES } from "./data.js";
import { buildIsland, flowField, tileTop } from "./island.js";
import { planNight, foeHpScale } from "./waves.js";
import { fromWorld, hexKey, makeRng, STEP_H } from "./hex.js";

const TAU = Math.PI * 2;
const TERRA_COST = 15;
const CLEAR_COST = 20;
const hyp = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// Pure rules: no rendering, no DOM, deterministic for a given seed and inputs.
// Everything the presentation layer needs is pushed to `events` and drained there.
export class World {
  constructor(def, { seed = def.seed ?? 1, difficulty = "normal", unlocked = 99 } = {}) {
    this.def = def;
    this.seed = seed;
    this.difficulty = DIFFICULTIES[difficulty] ? difficulty : "normal";
    this.diff = DIFFICULTIES[this.difficulty];
    this.island = buildIsland(def, seed);
    this.tiles = this.island.tiles;
    this.kinds = WARDEN_KEYS.filter((k) => WARDENS[k].unlock <= unlocked);
    this.rng = makeRng(seed + 991);
    this.phase = "day";
    this.night = 1;
    this.time = 0;
    this.nightTime = 0;
    this.dew = def.dew + this.diff.dew;
    this.heartMax = 20;
    this.heart = 20;
    this.wardens = [];
    this.foes = [];
    this.shots = [];
    this.zones = [];
    this.events = [];
    this.relics = [];
    this.offer = [];
    this.spells = { star: 0, rain: 0, lull: 0 };
    this.lull = 0;
    this.nextId = 1;
    this.mods = {
      dawnDew: 0, high: 0, wetDur: 0, wetVuln: 0, chain: 0, shock: 0, freeze: 0, chill: 0, burn: 0, burnSpread: 0,
      burstR: 0, burstD: 0, thornShots: 0, kin: 0, solo: 0, spellCd: 0, twin: 0, terra: 0, ley: 0, shatter: 0,
      steamStun: 0, shred: 0, boss: 0, haste: 0, hp: 0, regen: 0, bounty: 0, prelude: 0, chorus: 0, dmg: 0,
    };
    this.stats = { kills: 0, reactions: {}, dmg: {}, leaks: 0, dewEarned: 0 };
    this.refreshPaths();
    this.planNext();
  }

  emit(type, data) {
    this.events.push({ type, ...data });
  }
  drain() {
    const out = this.events;
    this.events = [];
    return out;
  }
  refreshPaths() {
    this.walk = flowField(this.island);
    this.leap = flowField(this.island, { leap: true });
  }
  planNext() {
    this.plan = planNight(this.def, this.night, this.seed, this.island.gates.length);
    this.planAt = 0;
  }
  tileAt(x, z) {
    const { q, r } = fromWorld(x, z);
    return this.tiles[this.island.index.get(hexKey(q, r)) ?? -1] || null;
  }
  get heartTile() {
    return this.tiles[this.island.heart];
  }
  wardenAt(tile) {
    return tile.w ? this.wardens.find((w) => w.id === tile.w) : null;
  }

  // ---- building ---------------------------------------------------------

  // A change is legal only while every gate and every walking foe keeps a route.
  #routesOpen(change) {
    const walk = flowField(this.island, change);
    for (const g of this.island.gates) if (!Number.isFinite(walk.dist[g])) return false;
    const leap = change.lift ? null : flowField(this.island, { ...change, leap: true });
    for (const f of this.foes) {
      if (f.fly) continue;
      const field = f.leap ? leap || this.leap : walk;
      if (!Number.isFinite(field.dist[f.tile]) || (f.to >= 0 && !Number.isFinite(field.dist[f.to]))) return false;
    }
    return true;
  }
  #crowded(tile) {
    return this.foes.some((f) => !f.fly && (f.tile === tile.i || f.to === tile.i));
  }
  // Repeating the same warden costs 14% more each time, so mixed gardens pay off.
  costOf(kind) {
    const same = this.wardens.reduce((n, w) => n + (w.kind === kind), 0);
    return Math.round((WARDENS[kind].cost * (1 + same * 0.14)) / 5) * 5;
  }
  canPlace(kind, tile) {
    const d = WARDENS[kind];
    if (!tile || !d) return { ok: false, why: "这里不能种" };
    if (!this.kinds.includes(kind)) return { ok: false, why: "尚未解锁" };
    if (tile.i === this.island.heart) return { ok: false, why: "这是心树" };
    if (this.island.gates.includes(tile.i)) return { ok: false, why: "裂隙上不能种" };
    if (tile.w) return { ok: false, why: "已经有芽灵了" };
    if (tile.ob) return { ok: false, why: "先清除障碍" };
    if (tile.kind === "water" && kind !== "tide") return { ok: false, why: "只有潮笛能种在水里" };
    if (this.dew < this.costOf(kind)) return { ok: false, why: "露光不足" };
    if (this.#crowded(tile)) return { ok: false, why: "敌人挡住了" };
    if (!this.#routesOpen({ block: tile.i })) return { ok: false, why: "不能完全堵死道路" };
    return { ok: true };
  }
  place(kind, tile) {
    const check = this.canPlace(kind, tile);
    if (!check.ok) return check;
    const cost = this.costOf(kind);
    this.dew -= cost;
    const w = {
      id: this.nextId++, kind, tile: tile.i, x: tile.x, z: tile.z, level: 1, evo: -1, spent: cost,
      hp: 0, maxHp: 0, cool: 0.35, aim: 0, focus: null, heat: 0, beams: [], stun: 0, count: 0, mode: "first", s: null, dealt: 0, haste: 0,
    };
    tile.w = w.id;
    this.wardens.push(w);
    this.#restat();
    w.hp = w.maxHp;
    this.refreshPaths();
    this.emit("place", { w });
    return { ok: true, w };
  }
  upgradeCost(w) {
    const cost = WARDENS[w.kind].cost;
    return w.level === 1 ? Math.round((cost * 0.9) / 5) * 5 : w.level === 2 ? Math.round((cost * 1.7) / 5) * 5 : Infinity;
  }
  upgrade(w, branch = 0) {
    const cost = this.upgradeCost(w);
    if (w.level >= 3) return { ok: false, why: "已经完全绽放" };
    if (this.dew < cost) return { ok: false, why: "露光不足" };
    this.dew -= cost;
    w.spent += cost;
    w.level++;
    if (w.level === 3) w.evo = branch ? 1 : 0;
    const before = w.maxHp;
    this.#restat();
    w.hp = Math.min(w.maxHp, w.hp + w.maxHp - before + w.maxHp * 0.4);
    this.emit("upgrade", { w });
    return { ok: true };
  }
  sellValue(w) {
    return Math.floor(w.spent * (this.phase === "day" ? 0.8 : 0.6));
  }
  sell(w) {
    const value = this.sellValue(w);
    this.dew += value;
    this.#removeWarden(w);
    this.emit("sell", { w, value });
    return { ok: true, value };
  }
  #removeWarden(w) {
    this.wardens = this.wardens.filter((o) => o !== w);
    this.tiles[w.tile].w = 0;
    this.#restat();
    this.refreshPaths();
  }
  terraCost() {
    return Math.round(TERRA_COST * (1 - this.mods.terra));
  }
  clearCost() {
    return CLEAR_COST;
  }
  canTerraform(tile, delta) {
    if (!tile) return { ok: false, why: "没有地块" };
    if (tile.i === this.island.heart || this.island.gates.includes(tile.i)) return { ok: false, why: "这里不能塑地" };
    const h = tile.h + delta;
    if (h > 4) return { ok: false, why: "已经是最高" };
    if (h < 0 || (tile.kind === "water" && delta < 0)) return { ok: false, why: "已经是最低" };
    if (this.dew < this.terraCost()) return { ok: false, why: "露光不足" };
    if (this.#crowded(tile)) return { ok: false, why: "敌人挡住了" };
    if (!this.#routesOpen({ lift: { i: tile.i, h } })) return { ok: false, why: "不能完全堵死道路" };
    return { ok: true };
  }
  terraform(tile, delta) {
    const check = this.canTerraform(tile, delta);
    if (!check.ok) return check;
    this.dew -= this.terraCost();
    if (tile.kind === "water") tile.kind = "land"; // raising a pool turns it into ground level + 1
    tile.h += delta;
    this.#restat();
    this.refreshPaths();
    this.emit("terraform", { tile, delta });
    return { ok: true };
  }
  clear(tile) {
    if (!tile?.ob) return { ok: false, why: "这里没有障碍" };
    if (this.dew < CLEAR_COST) return { ok: false, why: "露光不足" };
    this.dew -= CLEAR_COST;
    const ob = tile.ob;
    tile.ob = null;
    this.refreshPaths();
    this.emit("clear", { tile, ob });
    return { ok: true };
  }

  // Derived stats, recomputed whenever the board or relics change.
  statsFor(kind, level, evo, tile) {
    const d = WARDENS[kind];
    const e = evo >= 0 ? d.evo[evo] : {};
    const m = this.mods;
    const h = tile ? tile.h : 0;
    const perStep = 0.06 * (1 + m.high);
    return {
      element: e.element || d.element,
      dmg: d.dmg * LEVEL_POWER[level - 1] * (e.dmgMul || 1) * (1 + h * perStep) * (tile?.ley ? 1.25 + 0.25 * m.ley : 1),
      range: d.range + (level - 1) * 0.25 + (e.rangeAdd || 0) + h * 0.22 * (1 + m.high),
      rate: d.rate * (e.rateMul || 1),
      hp: d.hp * LEVEL_HP[level - 1] * (e.hpMul || 1) * (1 + m.hp),
      e,
    };
  }
  #restat() {
    const m = this.mods;
    for (const w of this.wardens) {
      const tile = this.tiles[w.tile];
      const s = this.statsFor(w.kind, w.level, w.evo, tile);
      const kinds = new Set();
      let bonus = 1 + m.dmg;
      for (const n of tile.nb) {
        const o = n >= 0 && this.wardenAt(this.tiles[n]);
        if (!o) continue;
        kinds.add(o.kind);
        if (o.kind === "dew") bonus += m.chorus;
      }
      if (m.kin) bonus += m.kin * [...kinds].filter((k) => k !== w.kind).length;
      if (!kinds.size) bonus += m.solo;
      s.dmg *= bonus;
      let haste = 1 + m.haste;
      let aura = 0;
      for (const g of this.wardens) {
        if (g === w || g.kind !== "gale" || hyp(g, w) > WARDENS.gale.auraRange) continue;
        aura = Math.max(aura, WARDENS.gale.aura * (g.evo === 0 ? WARDENS.gale.evo[0].auraMul : 1) * (1 + 0.15 * (g.level - 1)));
      }
      haste += aura;
      if (w.kind === "tide" && tile.kind === "water") haste += 0.3;
      s.haste = haste;
      const ratio = w.maxHp ? w.hp / w.maxHp : 1;
      w.maxHp = Math.round(s.hp);
      w.hp = w.maxHp * ratio;
      w.s = s;
    }
  }

  // ---- phases -----------------------------------------------------------

  startNight() {
    if (this.phase !== "day") return false;
    this.phase = "night";
    this.nightTime = 0;
    this.planAt = 0;
    for (const w of this.wardens) w.cool = Math.min(w.cool, 0.5);
    this.emit("night", { night: this.night });
    return true;
  }
  #endNight() {
    this.shots = [];
    this.zones = [];
    for (const w of this.wardens) {
      w.hp = Math.min(w.maxHp, w.hp + w.maxHp * 0.6);
      w.heat = 0;
      w.beams = [];
      w.stun = 0;
    }
    if (this.night >= this.def.nights) {
      this.phase = "won";
      this.emit("won", { stars: this.stars() });
      return;
    }
    const income = 62 + Math.min(this.night, 12) * 9 + this.mods.dawnDew;
    this.#earn(income);
    this.phase = "dawn";
    this.offer = this.#rollRelics();
    this.emit("dawn", { night: this.night, income });
    if (!this.offer.length) this.pickRelic(null);
  }
  #rollRelics() {
    const pool = Object.keys(RELICS).filter((id) => !this.relics.includes(id) && this.#useful(id));
    const out = [];
    while (out.length < 3 && pool.length) {
      const weights = pool.map((id) => (RELICS[id].rare ? 0.45 : 1));
      let roll = this.rng() * weights.reduce((a, b) => a + b, 0);
      let i = 0;
      while (i < pool.length - 1 && (roll -= weights[i]) > 0) i++;
      out.push(pool.splice(i, 1)[0]);
    }
    return out;
  }
  // Never offer a relic whose warden is still locked on this isle.
  #useful(id) {
    const need = { rod: "volt", ember: "cinder", revel: "spore", boiler: "cinder", deepcold: "frost", icestorm: "frost" }[id];
    return !need || this.kinds.includes(need);
  }
  pickRelic(id) {
    if (this.phase !== "dawn") return false;
    if (id) {
      if (!this.offer.includes(id)) return false;
      const relic = RELICS[id];
      this.relics.push(id);
      for (const [k, v] of Object.entries(relic.add)) this.mods[k] += v;
      const now = relic.now || {};
      if (now.dew) this.#earn(now.dew);
      if (now.heartMax) this.heartMax += now.heartMax;
      if (now.heart) this.heart = Math.min(this.heartMax, this.heart + now.heart);
      if (now.ley) {
        const spots = this.rng.shuffle(this.tiles.filter((t) => t.kind === "land" && !t.ley && !t.ob && !t.keep));
        for (const t of spots.slice(0, now.ley)) t.ley = true;
        this.emit("ley", {});
      }
    }
    this.offer = [];
    this.night++;
    this.phase = "day";
    this.#restat();
    this.planNext();
    this.emit("day", { night: this.night, relic: id });
    return true;
  }
  stars() {
    return this.heart >= this.heartMax * 0.9 ? 3 : this.heart >= this.heartMax * 0.5 ? 2 : 1;
  }
  #earn(n) {
    this.dew += n;
    this.stats.dewEarned += n;
  }

  // ---- spells -----------------------------------------------------------

  cast(id, x = 0, z = 0) {
    const s = SPELLS[id];
    if (!s || this.phase !== "night") return { ok: false, why: "夜歌只能在夜里吟唱" };
    if (this.spells[id] > 0) return { ok: false, why: "还在冷却" };
    this.spells[id] = s.cd * (1 - this.mods.spellCd);
    if (id === "lull") {
      this.lull = s.dur;
      this.emit("spell", { id, x: 0, z: 0 });
    } else if (id === "rain") {
      this.zones.push({ id: this.nextId++, kind: "rain", x, z, r: s.radius, t: s.dur, tick: 0 });
      this.emit("spell", { id, x, z, r: s.radius });
    } else {
      const power = s.dmg * (1 + (this.night - 1) * 0.1);
      for (let i = 0; i <= this.mods.twin; i++)
        this.shots.push({ id: this.nextId++, kind: "star", x, z, tx: x + i * 1.1, tz: z - i * 0.8, t: -i * 0.35, T: 0.85, dmg: power, splash: s.radius, element: "heavy" });
      this.emit("spell", { id, x, z, r: s.radius });
    }
    return { ok: true };
  }

  // ---- simulation -------------------------------------------------------

  step(dt) {
    this.time += dt;
    if (this.phase !== "night") return;
    this.nightTime += dt;
    for (const k in this.spells) this.spells[k] = Math.max(0, this.spells[k] - dt);
    this.lull = Math.max(0, this.lull - dt);
    while (this.planAt < this.plan.length && this.plan[this.planAt].t <= this.nightTime) {
      const s = this.plan[this.planAt++];
      this.spawn(s.type, this.island.gates[s.gate], s);
    }
    this.#stepZones(dt);
    for (const f of this.foes) if (!f.dead) this.#stepFoe(f, dt);
    for (const w of this.wardens) this.#stepWarden(w, dt);
    this.#stepShots(dt);
    this.foes = this.foes.filter((f) => !f.dead);
    if (this.heart <= 0) {
      this.phase = "lost";
      this.emit("lost", { night: this.night });
    } else if (this.planAt >= this.plan.length && !this.foes.length) this.#endNight();
  }

  spawn(type, tileIndex, { elite = false, x, z, boss = false } = {}) {
    const d = FOES[type];
    const t = this.tiles[tileIndex];
    const scale = foeHpScale(this.def, this.night) * this.diff.hp * (d.boss ? this.def.bossHp * 0.8 : 1);
    const hp = Math.round(d.hp * scale * (elite ? 2.4 : 1));
    const off = this.rng.range(-0.3, 0.3);
    const f = {
      id: this.nextId++, type, hp, maxHp: hp, x: x ?? t.x, z: z ?? t.z, y: tileTop(t), tile: tileIndex, to: -1, off,
      dir: 0, speed: d.speed * this.rng.range(0.94, 1.06) * (elite ? 0.92 : 1), armor: d.armor || 0,
      fly: !!d.fly, leap: !!d.leap, boss: !!d.boss, elite, size: d.size * (elite ? 1.25 : 1),
      wet: 0, burn: 0, burnDps: 0, chill: 0, spore: 0, sporeDps: 0, frozen: 0, thaw: 0, stun: 0, steam: 0, corrode: 0,
      rx: {}, guard: 0, atk: 0, cast: this.rng.range(2, 4), target: 0, phase: 0, immune: 0, haste: 0, age: 0, dead: false, push: 0, fury: 0, steady: 0,
    };
    this.foes.push(f);
    this.emit("spawn", { f, boss });
    return f;
  }

  // Remaining distance to the heart; lower means more urgent.
  remaining(f) {
    const H = this.heartTile;
    if (f.fly) return hyp(f, H) / 1.73;
    const field = f.leap ? this.leap : this.walk;
    const to = f.to >= 0 ? f.to : f.tile;
    const t = this.tiles[to];
    return Math.min(field.dist[to], 999) + Math.hypot(t.x - f.x, t.z - f.z) / 1.73;
  }

  #slow(f) {
    if (f.frozen > 0 || f.stun > 0 || f.immune > 0) return 0;
    let k = 1;
    if (f.chill > 0) k *= 0.62 - this.mods.chill;
    if (f.steam > 0) k *= 0.6;
    if (this.lull > 0) k *= 0.4;
    if (f.puddle > 0) k *= 0.75;
    if (f.boss) k = 1 - (1 - k) * 0.5;
    if (f.haste > 0) k *= 1.45;
    return k;
  }

  #stepFoe(f, dt) {
    const d = FOES[f.type];
    f.age += dt;
    for (const k of ["wet", "burn", "chill", "spore", "frozen", "thaw", "stun", "steam", "corrode", "immune", "haste", "puddle"])
      if (f[k] > 0) f[k] -= dt;
    for (const k in f.rx) if (f.rx[k] > 0) f.rx[k] -= dt;
    if (f.burn > 0) this.#dot(f, f.burnDps * (1 + this.mods.burn) * dt, "fire");
    if (f.dead) return;
    if (f.spore > 0) this.#dot(f, f.sporeDps * dt, "spore");
    if (f.dead) return;
    f.guard = Math.max(0, f.guard - dt);
    this.#abilities(f, d, dt);
    if (f.dead) return;

    let k = this.#slow(f);
    f.moving = k > 0;
    f.attacking = false;

    // Knockback slides the foe back along its route.
    if (f.push > 0) {
      const amount = Math.min(f.push, dt * 5);
      f.push -= amount;
      this.#slide(f, -amount);
      f.moving = false;
      return;
    }
    if (!f.fly && k > 0 && !f.boss) {
      const victim = this.#victim(f, d);
      if (victim) {
        f.attacking = true;
        f.moving = false;
        f.dir = Math.atan2(victim.z - f.z, victim.x - f.x);
        f.atk -= dt * k;
        if (f.atk <= 0) {
          f.atk = 0.9;
          const dmg = (d.siege || 9 + d.threat * 2) * (f.elite ? 1.5 : 1) * (1 + (this.night - 1) * 0.06) * (1 + f.fury * 0.1);
          f.fury++; // stalled foes hit harder and harder, so no fight can last forever
          this.emit("bite", { f, w: victim });
          this.#hurtWarden(victim, dmg);
          if (victim.s?.e.reflect) this.damage(f, victim.s.e.reflect * LEVEL_POWER[2], "heavy", victim);
        }
        return;
      }
    }
    if (k > 0) this.#slide(f, f.speed * k * dt);
  }

  // Every shove makes the foe harder to move, so nothing can be juggled forever.
  #shove(f, amount) {
    if (f.dead) return;
    f.push = Math.max(f.push, (amount * (f.boss ? 0.15 : 1)) / (1 + f.steady * 0.3));
    f.steady++;
  }

  #victim(f, d) {
    let best = null;
    let bestD = Infinity;
    for (const w of this.wardens) {
      const dist = hyp(w, f);
      const taunt = w.kind === "stone" && dist < 1.95;
      if (!taunt && !(d.siege && dist < 1.95)) continue;
      if (taunt && !d.siege) {
        if ((w.holding || 0) >= WARDENS.stone.taunt + w.level - 1 && !w.held?.has(f.id)) continue;
      }
      const score = dist - (w.kind === "stone" ? 3 : 0);
      if (score < bestD) {
        bestD = score;
        best = w;
      }
    }
    if (best?.kind === "stone") {
      best.held ||= new Set();
      best.held.add(f.id);
      best.holding = best.held.size;
    }
    return best;
  }

  #slide(f, amount) {
    const H = this.heartTile;
    if (f.fly) {
      const dist = hyp(f, H);
      f.dir = Math.atan2(H.z - f.z, H.x - f.x);
      if (amount > 0 && dist < 0.9) return this.#leak(f);
      f.x += Math.cos(f.dir) * amount;
      f.z += Math.sin(f.dir) * amount;
      const t = this.tileAt(f.x, f.z);
      if (t) f.tile = t.i;
      return;
    }
    const field = f.leap ? this.leap : this.walk;
    if (amount < 0) {
      // Step back towards wherever it came from, never through a warden.
      const t = this.tiles[f.tile];
      let back = null;
      let far = -1;
      for (const n of t.nb) {
        const m = this.tiles[n];
        if (!m || m.w || m.ob || !Number.isFinite(field.dist[n]) || field.next[n] !== f.tile) continue;
        if (field.dist[n] > far) {
          far = field.dist[n];
          back = m;
        }
      }
      const goal = back || t;
      const dx = goal.x - f.x;
      const dz = goal.z - f.z;
      const len = Math.hypot(dx, dz);
      if (len > 0.05) {
        const m = Math.min(len, -amount);
        f.x += (dx / len) * m;
        f.z += (dz / len) * m;
      }
      const now = this.tileAt(f.x, f.z);
      if (now && !now.w && !now.ob) f.tile = now.i;
      f.to = -1;
      return;
    }
    let left = amount;
    for (let guard = 0; guard < 4 && left > 1e-6; guard++) {
      if (f.tile === this.island.heart) return this.#leak(f);
      if (f.to < 0 || this.tiles[f.to].w || this.tiles[f.to].ob || !this.#linked(f)) f.to = field.next[f.tile];
      if (f.to < 0) {
        // Stranded (should be prevented by route checks): take any open neighbour.
        f.to = this.tiles[f.tile].nb.find((n) => n >= 0 && Number.isFinite(field.dist[n])) ?? -1;
        if (f.to < 0) return;
      }
      const goal = this.tiles[f.to];
      const from = this.tiles[f.tile];
      const lane = Math.atan2(goal.z - from.z, goal.x - from.x) + Math.PI / 2;
      const wide = f.to === this.island.heart ? 0 : f.off;
      const gx = goal.x + Math.cos(lane) * wide;
      const gz = goal.z + Math.sin(lane) * wide;
      const dx = gx - f.x;
      const dz = gz - f.z;
      const len = Math.hypot(dx, dz);
      const reach = f.to === this.island.heart ? 0.75 : 0.08;
      if (len <= reach) {
        f.tile = f.to;
        f.to = field.next[f.tile];
        if (f.tile === this.island.heart) return this.#leak(f);
        continue;
      }
      const m = Math.min(len - reach * 0.5, left);
      f.dir = Math.atan2(dz, dx);
      f.x += (dx / len) * m;
      f.z += (dz / len) * m;
      left -= m;
      if (goal.kind === "water" && len < 1) this.#wet(f, 1.2);
    }
  }
  #linked(f) {
    return f.leap || Math.abs(this.tiles[f.to].h - this.tiles[f.tile].h) <= 1;
  }

  #leak(f) {
    f.dead = true;
    const toll = FOES[f.type].toll + (f.elite ? 1 : 0);
    this.heart = Math.max(0, this.heart - toll);
    this.stats.leaks += toll;
    this.emit("leak", { f, toll });
  }

  #abilities(f, d, dt) {
    if (d.ward)
      for (const o of this.foes)
        if (o !== f && !o.dead && o.type !== "magnet" && hyp(o, f) < d.ward) o.guard = 0.25;
    if (!d.heal && !d.boss) return;
    if (f.stun > 0 || f.frozen > 0) return;
    f.cast -= dt;
    if (d.heal && f.cast <= 0) {
      f.cast = 3;
      const healed = [];
      for (const o of this.foes)
        if (o.type !== "mender" && !o.dead && !o.boss && o.hp < o.maxHp && hyp(o, f) < 2.8) {
          o.hp = Math.min(o.maxHp, o.hp + o.maxHp * d.heal);
          healed.push(o);
        }
      if (healed.length) this.emit("mend", { f, healed });
    }
    if (!d.boss) return;
    if (f.type === "dredger") {
      if (f.cast <= 0) {
        f.cast = f.phase ? 5 : 7;
        f.slam = 0.6;
        this.emit("slam", { f, r: 3 });
        for (const w of [...this.wardens])
          if (hyp(w, f) < 3) {
            w.stun = Math.max(w.stun, 2);
            this.#hurtWarden(w, 95 * this.diff.hp);
          }
      }
      if (!f.phase && f.hp < f.maxHp * 0.5) {
        f.phase = 1;
        f.speed *= 1.35;
        this.emit("enrage", { f });
        for (let i = 0; i < 5; i++) this.spawn("scuttler", f.tile, { x: f.x + Math.cos(i) * 0.4, z: f.z + Math.sin(i) * 0.4 });
      }
    } else if (f.type === "bell") {
      if (f.cast <= 0) {
        f.cast = 7.5;
        this.emit("toll", { f, r: 4.2 });
        for (const w of this.wardens) if (hyp(w, f) < 4.2) w.stun = Math.max(w.stun, 2.6);
        for (const o of this.foes) if (o !== f) o.haste = 3.2;
      }
      if (f.phase < 2 && f.hp < f.maxHp * (f.phase ? 0.33 : 0.66)) {
        f.phase++;
        this.emit("enrage", { f });
        for (let i = 0; i < 4; i++) this.spawn("moth", f.tile, { x: f.x + Math.cos(i * 1.57), z: f.z + Math.sin(i * 1.57) });
      }
    } else if (f.type === "sun") {
      if (f.immune <= 0 && f.cast <= 0) {
        f.cast = 5.5;
        const near = this.wardens.filter((w) => hyp(w, f) < 8.5).sort((a, b) => b.spent - a.spent).slice(0, 1 + f.phase);
        for (const w of near) {
          this.emit("lance", { f, w });
          w.stun = Math.max(w.stun, 1);
          this.#hurtWarden(w, 170 * this.diff.hp);
        }
      }
      if (f.phase < 2 && f.hp < f.maxHp * (f.phase ? 0.33 : 0.66)) {
        f.phase++;
        f.immune = 4;
        this.emit("eclipse", { f });
        const crew = f.phase === 1 ? ["saw", "saw", "kettle", "scuttler", "scuttler"] : ["magnet", "kettle", "kettle", "mender", "springer", "springer"];
        crew.forEach((type, i) => this.spawn(type, f.tile, { x: f.x + Math.cos(i) * 0.6, z: f.z + Math.sin(i) * 0.6 }));
      }
    }
  }

  // ---- damage and elements ---------------------------------------------

  #hurtWarden(w, dmg) {
    w.hp -= dmg;
    w.hurt = 0.2;
    this.emit("hurt", { w, dmg });
    if (w.hp <= 0) {
      this.emit("fall", { w });
      this.#removeWarden(w);
    }
  }
  #dot(f, dmg, element) {
    if (f.immune > 0) return;
    f.hp -= dmg * (f.corrode > 0 ? 1.25 : 1) * (f.boss || f.elite ? 1 + this.mods.boss : 1);
    if (f.hp <= 0) this.#kill(f, element);
  }
  #wet(f, dur) {
    f.wet = Math.max(f.wet, dur * (1 + this.mods.wetDur));
  }
  #react(f, id, gap = 0.7) {
    if (f.rx[id] > 0) return false;
    f.rx[id] = gap;
    this.stats.reactions[id] = (this.stats.reactions[id] || 0) + 1;
    this.emit("react", { id, f, x: f.x, z: f.z, y: f.y });
    return true;
  }
  #freeze(f, dur) {
    if (f.thaw > 0) return false;
    const time = dur * (1 + this.mods.freeze) * (f.boss ? 0.35 : 1);
    f.frozen = time;
    f.thaw = time + (f.boss ? 7 : 3);
    return true;
  }

  // Every elemental hit goes through here. `src` is the warden credited (or null).
  damage(f, amount, element, src, o = {}) {
    if (f.dead) return 0;
    if (f.immune > 0) {
      this.emit("block", { f });
      return 0;
    }
    const m = this.mods;
    let dmg = amount;
    if (f.wet > 0) dmg *= 1 + m.wetVuln;
    if (f.corrode > 0) dmg *= 1.25;
    if (f.boss || f.elite) dmg *= 1 + m.boss;

    if (element === "water") {
      if (f.burn > 0 && this.#react(f, "steam")) {
        f.burn = 0;
        f.steam = 2;
        dmg += 18 + amount * 0.6;
        if (m.steamStun) f.stun = Math.max(f.stun, m.steamStun * (f.boss ? 0.4 : 1));
      }
      this.#wet(f, o.wet || 4);
    } else if (element === "frost") {
      if (f.wet > 0 && f.frozen <= 0 && f.thaw <= 0 && this.#freeze(f, 1.8)) {
        this.#react(f, "freeze", 0);
        f.wet = 0;
      }
      f.chill = Math.max(f.chill, o.chill || 2.5);
      f.burn = 0;
    } else if (element === "fire") {
      if ((f.chill > 0 || f.frozen > 0) && this.#react(f, "melt", 1)) {
        f.chill = 0;
        f.frozen = 0;
        dmg = dmg * 2.4 + 14;
      }
      if (f.spore > 0 && this.#react(f, "sporeburst", 1)) {
        f.spore = 0;
        this.#burst(f, src);
      }
      if (f.wet > 0) f.wet = Math.max(0, f.wet - 0.5);
      else {
        f.burn = Math.max(f.burn, o.burn || 3);
        f.burnDps = Math.max(f.burnDps, 6 + amount * 0.7);
      }
    } else if (element === "volt") {
      if (f.wet > 0 && !o.echo && this.#react(f, "shock", 0.5)) {
        const power = (dmg * 0.7 + 8) * (1 + m.shock);
        const linked = this.foes.filter((e) => e !== f && !e.dead && e.wet > 0 && hyp(e, f) < 3.4).slice(0, 7);
        for (const e of linked) {
          this.emit("arc", { from: f, to: e, kind: "shock" });
          this.damage(e, power, "volt", src, { echo: true });
        }
        dmg += power * 0.6;
        f.stun = Math.max(f.stun, f.boss ? 0.08 : 0.3);
      }
    } else if (element === "spore") {
      f.spore = Math.max(f.spore, o.spore || 3);
      f.sporeDps = Math.max(f.sporeDps, o.dps || 6);
      if (o.corrode) f.corrode = 3;
    } else if (element === "heavy") {
      if (f.frozen > 0 && this.#react(f, "shatter", 0.2)) {
        f.frozen = 0;
        const power = (dmg * 1.4 + 30) * (1 + m.shatter * 0.8);
        dmg += power;
        for (const e of this.#within(f.x, f.z, 1.7 * (1 + m.shatter * 0.4)))
          if (e !== f) this.damage(e, power * 0.55, "frost", src, { echo: true });
      }
    } else if (element === "wind" && (f.burn > 0 || f.spore > 0) && this.#react(f, "spread", 1.5)) {
      for (const e of this.#within(f.x, f.z, 2.4)) {
        if (e === f) continue;
        if (f.burn > 0 && e.wet <= 0) {
          e.burn = Math.max(e.burn, 3);
          e.burnDps = Math.max(e.burnDps, f.burnDps);
        }
        if (f.spore > 0) {
          e.spore = Math.max(e.spore, 3);
          e.sporeDps = Math.max(e.sporeDps, f.sporeDps);
        }
      }
    }

    const armor = f.corrode > 0 ? 0 : Math.max(0, f.armor - m.shred);
    if (armor && !o.tick) dmg = Math.max(dmg * 0.25, dmg - armor);
    else if (armor) dmg *= 0.75;
    if (f.guard > 0) dmg *= 0.5;
    f.hp -= dmg;
    f.flash = 1;
    if (src?.kind) {
      src.dealt += dmg;
      this.stats.dmg[src.kind] = (this.stats.dmg[src.kind] || 0) + dmg;
    }
    if (!o.tick) this.emit("hit", { f, dmg, element, x: f.x, y: f.y, z: f.z });
    if (f.hp <= 0) this.#kill(f, element);
    return dmg;
  }
  #burst(f, src) {
    const m = this.mods;
    const r = 1.9 * (1 + m.burstR);
    const power = (34 + f.sporeDps * 3.2) * (1 + m.burstD);
    this.emit("burst", { x: f.x, y: f.y, z: f.z, r });
    for (const z of this.zones)
      if (z.kind === "cloud" && Math.hypot(z.x - f.x, z.z - f.z) < z.r + 0.6) z.t = Math.min(z.t, 0.15);
    for (const e of this.#within(f.x, f.z, r)) this.damage(e, power, "heavy", src);
  }
  #kill(f, element) {
    if (f.dead) return;
    f.dead = true;
    const d = FOES[f.type];
    const reward = d.reward * (f.elite ? 2.5 : 1) * (1 + this.mods.bounty) * (12 / (11 + this.night)) * (this.def.nights === Infinity ? 0.86 ** Math.max(0, this.night - 5) : 1);
    this.#earn(Math.round(reward));
    this.stats.kills++;
    this.emit("die", { f, element, reward: Math.round(reward) });
    if (d.spawn)
      for (let i = 0; i < d.spawn; i++) {
        const a = (i / d.spawn) * TAU;
        const s = this.spawn("scuttler", f.tile, { x: f.x + Math.cos(a) * 0.35, z: f.z + Math.sin(a) * 0.35 });
        s.to = f.to;
      }
    if (this.mods.burnSpread && f.burn > 0)
      for (const e of this.#within(f.x, f.z, 1.9)) {
        if (e.wet > 0) continue;
        e.burn = Math.max(e.burn, 3);
        e.burnDps = Math.max(e.burnDps, f.burnDps);
      }
  }
  #within(x, z, r, fly = true) {
    return this.foes.filter((f) => !f.dead && (fly || !f.fly) && Math.hypot(f.x - x, f.z - z) < r + f.size * 0.4);
  }

  // ---- wardens ----------------------------------------------------------

  #targets(w, { fly = true, min = 0, n = 1 } = {}) {
    const list = this.foes.filter((f) => {
      if (f.dead || (!fly && f.fly)) return false;
      const d = hyp(w, f);
      return d <= w.s.range + f.size * 0.3 && d >= min;
    });
    const key = w.mode === "strong" ? (f) => -f.hp : w.mode === "near" ? (f) => hyp(w, f) : (f) => this.remaining(f);
    return list.map((f) => [key(f), f]).sort((a, b) => a[0] - b[0]).slice(0, n).map((p) => p[1]);
  }
  #stepWarden(w, dt) {
    const d = WARDENS[w.kind];
    const s = w.s;
    const e = s.e;
    if (w.hurt > 0) w.hurt -= dt;
    const regen = (e.regen || 0) + w.maxHp * this.mods.regen;
    if (regen) w.hp = Math.min(w.maxHp, w.hp + regen * dt);
    if (w.held?.size) {
      for (const id of w.held) if (!this.foes.some((f) => f.id === id && !f.dead && hyp(f, w) < 2.3)) w.held.delete(id);
      w.holding = w.held.size;
    }
    if (w.stun > 0) {
      w.stun -= dt;
      w.beams = [];
      w.heat = 0;
      w.firing = false;
      return;
    }
    const haste = s.haste + (this.nightTime < 15 ? this.mods.prelude : 0);
    if (w.kind === "dawn") return this.#beam(w, d, dt * haste, dt);
    w.cool -= dt * haste;
    if (w.cool > 0) return;
    const fire = (extra) => {
      w.cool = s.rate;
      w.count++;
      this.emit("fire", { w, ...extra });
    };
    const face = (f) => (w.aim = Math.atan2(f.z - w.z, f.x - w.x));
    const y = tileTop(this.tiles[w.tile]);

    if (w.kind === "dew") {
      const gain = Math.round(d.yield * (1 + 0.45 * (w.level - 1)) * (e.yieldMul || 1));
      this.#earn(gain);
      fire({ gain });
      if (e.soothe) {
        for (const f of this.#within(w.x, w.z, s.range)) f.steam = Math.max(f.steam, 3);
        for (const o of this.wardens) if (hyp(o, w) < s.range) o.hp = Math.min(o.maxHp, o.hp + o.maxHp * 0.25);
      }
      return;
    }
    if (w.kind === "stone" || (w.kind === "frost" && !e.shards)) {
      const near = this.#within(w.x, w.z, s.range, w.kind === "frost");
      if (!near.length) return;
      face(near[0]);
      const deep = e.deepFreeze && w.count % 4 === 3;
      fire({ r: s.range, deep });
      for (const f of near) {
        this.damage(f, s.dmg, s.element, w, { chill: d.chill });
        if (e.stun) f.stun = Math.max(f.stun, e.stun * (f.boss ? 0.3 : 1));
        if (deep && !f.dead && this.#freeze(f, 1.6)) this.emit("react", { id: "freeze", f, x: f.x, y: f.y, z: f.z });
      }
      return;
    }
    if (w.kind === "gale") {
      const [t] = this.#targets(w);
      if (!t) return;
      face(t);
      fire({});
      for (const f of this.#cone(w, 0.75)) {
        this.damage(f, s.dmg, "wind", w);
        this.#shove(f, d.knock * (e.knockMul || 1) * (f.size > 0.55 ? 0.7 : 1));
      }
      return;
    }
    if (w.kind === "cinder") {
      const [t] = this.#targets(w);
      w.firing = !!t;
      if (!t) return;
      face(t);
      fire({ quiet: true });
      for (const f of this.#cone(w, d.cone)) this.damage(f, s.dmg, "fire", w, { burn: d.burn, tick: true });
      if (e.lava && w.count % 14 === 1)
        this.zones.push({ id: this.nextId++, kind: "lava", x: t.x, z: t.z, r: 1.05, t: 4, tick: 0, dps: s.dmg * 2.4, src: w });
      return;
    }
    if (w.kind === "volt") {
      const [t] = this.#targets(w);
      if (!t) return;
      face(t);
      fire({ strike: !!e.strike });
      let from = null;
      let cur = t;
      let power = s.dmg;
      const seen = new Set();
      const jumps = d.chain + this.mods.chain + (e.chainAdd || 0);
      for (let i = 0; i <= jumps && cur; i++) {
        seen.add(cur);
        this.emit("arc", from ? { from, to: cur, kind: "volt" } : { w, to: cur, kind: e.strike ? "strike" : "volt" });
        this.damage(cur, power, "volt", w);
        if (e.stun && !cur.dead) cur.stun = Math.max(cur.stun, e.stun * (cur.boss ? 0.25 : 1));
        if (!e.noFalloff) power *= 0.72;
        from = cur;
        const at = cur;
        cur = this.foes.filter((f) => !f.dead && !seen.has(f) && hyp(f, at) < 2.7).sort((a, b) => hyp(a, at) - hyp(b, at))[0];
      }
      return;
    }
    if (w.kind === "thorn") {
      if (e.pierce) {
        const [t] = this.#targets(w);
        if (!t) return;
        face(t);
        fire({ heavy: true });
        const len = s.range + 1;
        this.emit("rail", { w, y: y + 0.8, x2: w.x + Math.cos(w.aim) * len, z2: w.z + Math.sin(w.aim) * len });
        for (let n = 0; n <= this.mods.thornShots; n++)
          for (const f of [...this.foes]) {
            const dx = f.x - w.x;
            const dz = f.z - w.z;
            const along = dx * Math.cos(w.aim) + dz * Math.sin(w.aim);
            const side = Math.abs(-dx * Math.sin(w.aim) + dz * Math.cos(w.aim));
            if (!f.dead && along > 0 && along < len && side < 0.45 + f.size * 0.4) this.damage(f, s.dmg * (n ? 0.5 : 1), "heavy", w);
          }
        return;
      }
      const n = (e.burst || 1) + this.mods.thornShots;
      const list = this.#targets(w, { n });
      if (!list.length) return;
      face(list[0]);
      fire({});
      for (let i = 0; i < n; i++) this.#shoot(w, list[i % list.length], "thorn", 17, y + 0.85, -i * 0.07);
      return;
    }
    if (w.kind === "frost") {
      const list = this.#targets(w, { n: e.shards });
      if (!list.length) return;
      face(list[0]);
      fire({ shards: true });
      for (let i = 0; i < e.shards; i++) this.#shoot(w, list[i % list.length], "shard", 11, y + 1, -i * 0.1);
      return;
    }
    if (w.kind === "tide") {
      const [t] = this.#targets(w);
      if (!t) return;
      face(t);
      fire({});
      this.#shoot(w, t, "water", 9.5, y + 1.05);
      return;
    }
    if (w.kind === "spore") {
      const [t] = this.#targets(w, { fly: false, min: d.min });
      if (!t) return;
      face(t);
      fire({});
      for (let i = 0; i < (e.bombs || 1); i++) {
        const lead = this.#lead(t, 1.05);
        const a = this.rng() * TAU;
        const off = i ? 1.1 : 0;
        this.shots.push({
          id: this.nextId++, kind: "spore", x: w.x, z: w.z, y0: y + 1, sx: w.x, sz: w.z, tx: lead.x + Math.cos(a) * off, tz: lead.z + Math.sin(a) * off,
          t: -i * 0.12, T: 1.05, dmg: s.dmg, src: w, splash: d.splash, element: "spore",
        });
      }
    }
  }
  // Predict a walker's position by following its route for `time` seconds.
  #lead(f, time) {
    let left = f.attacking ? 0 : f.speed * this.#slow(f) * time;
    let x = f.x;
    let z = f.z;
    let to = f.to;
    const field = f.leap ? this.leap : this.walk;
    while (left > 0 && to >= 0) {
      const t = this.tiles[to];
      const len = Math.hypot(t.x - x, t.z - z);
      if (len > left) return { x: x + ((t.x - x) / len) * left, z: z + ((t.z - z) / len) * left };
      left -= len;
      x = t.x;
      z = t.z;
      to = field.next[to];
    }
    return { x, z };
  }
  #cone(w, half) {
    return this.#within(w.x, w.z, w.s.range).filter((f) => {
      let a = Math.atan2(f.z - w.z, f.x - w.x) - w.aim;
      a = Math.atan2(Math.sin(a), Math.cos(a));
      return Math.abs(a) < half || hyp(w, f) < 0.9;
    });
  }
  #shoot(w, target, kind, speed, y0, delay = 0) {
    this.shots.push({
      id: this.nextId++, kind, x: w.x, z: w.z, y0, sx: w.x, sz: w.z, tx: target.x, tz: target.z, target, speed, t: delay,
      T: Math.max(0.08, hyp(w, target) / speed), dmg: w.s.dmg, src: w, element: w.s.element,
    });
  }
  #beam(w, d, hdt, dt) {
    const s = w.s;
    const n = s.e.beams || 1;
    const list = this.#targets(w, { n });
    w.beams = list.map((f) => f.id);
    w.firing = list.length > 0;
    if (!list.length) {
      w.heat = Math.max(0, w.heat - dt * 1.5);
      w.focus = null;
      return;
    }
    if (w.focus !== list[0].id) {
      w.focus = list[0].id;
      w.heat *= 0.45;
      this.emit("focus", { w });
    }
    w.aim = Math.atan2(list[0].z - w.z, list[0].x - w.x);
    w.heat = Math.min(1, w.heat + hdt / d.rampTime);
    w.cool -= hdt;
    if (w.cool > 0) return;
    w.cool = s.rate;
    const max = s.e.ramp || d.ramp;
    for (const f of list) this.damage(f, s.dmg * (1 + (max - 1) * w.heat), "light", w, { tick: true });
  }

  #stepShots(dt) {
    for (const p of this.shots) {
      p.t += dt;
      if (p.target && !p.target.dead) {
        p.tx = p.target.x;
        p.tz = p.target.z;
      }
      if (p.t < p.T) continue;
      p.done = true;
      this.#land(p);
    }
    this.shots = this.shots.filter((p) => !p.done);
  }
  #land(p) {
    const w = p.src;
    if (p.kind === "star") {
      this.emit("impact", { kind: "star", x: p.tx, z: p.tz, r: p.splash });
      for (const f of this.#within(p.tx, p.tz, p.splash)) this.damage(f, p.dmg, "heavy", null);
      return;
    }
    const e = w.s.e;
    const d = WARDENS[w.kind];
    if (p.kind === "thorn" || p.kind === "shard") {
      if (p.target.dead) return;
      this.damage(p.target, p.dmg, p.element, w, { chill: 2.6 });
      return;
    }
    if (p.kind === "water") {
      const r = d.splash * (e.splashMul || 1);
      this.emit("impact", { kind: "water", x: p.tx, z: p.tz, r });
      for (const f of this.#within(p.tx, p.tz, r)) {
        this.damage(f, p.dmg, "water", w, { wet: d.wet });
        if (e.knock) this.#shove(f, e.knock);
      }
      if (e.puddle) this.zones.push({ id: this.nextId++, kind: "puddle", x: p.tx, z: p.tz, r: 1.3, t: 5, tick: 0, src: w });
      return;
    }
    this.emit("impact", { kind: "spore", x: p.tx, z: p.tz, r: d.splash });
    const dps = d.cloudDps * LEVEL_POWER[w.level - 1];
    for (const f of this.#within(p.tx, p.tz, d.splash, false)) this.damage(f, p.dmg, "spore", w, { dps, corrode: e.corrode });
    this.zones.push({ id: this.nextId++, kind: "cloud", x: p.tx, z: p.tz, r: d.splash, t: d.cloud, tick: 0, dps, corrode: e.corrode, src: w });
  }
  #stepZones(dt) {
    for (const z of this.zones) {
      z.t -= dt;
      z.tick -= dt;
      if (z.tick > 0) continue;
      z.tick = 0.4;
      const inside = this.#within(z.x, z.z, z.r, z.kind === "rain");
      for (const f of inside) {
        if (z.kind === "rain") this.damage(f, 3, "water", null, { tick: true });
        else if (z.kind === "puddle") {
          this.#wet(f, 2.5);
          f.puddle = 0.6;
        } else if (z.kind === "lava") this.damage(f, z.dps * 0.4, "fire", z.src, { tick: true });
        else {
          f.spore = Math.max(f.spore, 1.6);
          f.sporeDps = Math.max(f.sporeDps, z.dps);
          if (z.corrode) f.corrode = 2;
          if (f.burn > 0 && this.#react(f, "sporeburst", 1)) this.#burst(f, z.src);
        }
      }
      if (z.kind === "rain")
        for (const w of this.wardens) if (hyp(w, z) < z.r) w.hp = Math.min(w.maxHp, w.hp + w.maxHp * 0.03);
    }
    this.zones = this.zones.filter((z) => z.t > 0);
  }
}
export { STEP_H, tileTop };
