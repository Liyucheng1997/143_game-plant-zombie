import { FOES } from "./data.js";
import { makeRng } from "./hex.js";

// Deterministic night plan: [{ t, type, gate, elite }], sorted by time.
export function planNight(def, night, seed, gateCount) {
  const rng = makeRng(seed * 131 + night * 977);
  const endless = def.nights === Infinity;
  const late = Math.max(0, night - 8);
  let budget = def.base * (1 + (night - 1) * def.grow) * (endless ? 1.13 ** late : 1);
  const bossType = endless
    ? night % 5 === 0 ? ["dredger", "bell", "sun"][(night / 5 - 1) % 3] : null
    : def.boss[night];
  if (bossType) budget *= 0.72;
  const known = def.foes.filter(([, from]) => from <= night).map(([type]) => type);
  const fresh = def.foes.filter(([, from]) => from === night && night > 1).map(([type]) => type);
  const active = Math.min(gateCount, night === 1 ? 1 : night <= 3 ? 2 : 3);
  const gates = rng.shuffle([...Array(gateCount).keys()]).slice(0, active);

  const spawns = [];
  const squads = Math.min(9, 3 + Math.floor(night / 2));
  let t = 1.5;
  for (let s = 0; s < squads; s++) {
    const share = (budget / squads) * (0.7 + (0.6 * s) / Math.max(1, squads - 1));
    const type = s === 1 && fresh.length ? fresh[0] : s === 0 ? "scuttler" : rng.pick(known);
    const base = FOES[type];
    const count = Math.max(1, Math.min(14, Math.round(share / base.threat)));
    const left = share - count * base.threat;
    const gate = gates[s % gates.length];
    const gap = Math.max(0.42, Math.min(1.5, base.size * 1.7 + 0.15 - night * 0.02));
    const elite = night >= 4 && rng() < 0.2 + night * 0.02 ? Math.floor(count / 2) : -1;
    for (let i = 0; i < count; i++) spawns.push({ t: t + i * gap, type, gate, elite: i === elite });
    const escort = Math.round(left);
    for (let i = 0; i < escort; i++) spawns.push({ t: t + 0.6 + i * 0.7, type: "scuttler", gate, elite: false });
    t += Math.max(4.5, count * gap * 0.75 + 3.2);
  }
  if (bossType) spawns.push({ t: t + 1, type: bossType, gate: gates[0], elite: false, boss: true });
  return spawns.sort((a, b) => a.t - b.t);
}

export function previewNight(plan) {
  const out = new Map();
  for (const s of plan) {
    const key = s.gate + ":" + s.type;
    const e = out.get(key) || { gate: s.gate, type: s.type, count: 0, elite: 0 };
    e.count++;
    if (s.elite) e.elite++;
    out.set(key, e);
  }
  return [...out.values()];
}
export const foeHpScale = (def, night) =>
  def.nights === Infinity
    ? (1 + (night - 1) * 0.26) * 1.3 ** Math.max(0, night - 7)
    : 1 + (night - 1) * 0.26;
