import { ISLES, DIFFICULTIES } from "./data.js";

export const SAVE_KEY = "skyroot-nocturne-v1";
export const freshProgress = () => ({ stars: {}, difficulty: "normal", best: 0, seen: [], tutorial: false });

// Never trust stored data: unlocks are derived from consecutive cleared isles.
export function sanitizeProgress(raw) {
  const out = freshProgress();
  if (!raw || typeof raw !== "object") return out;
  if (Object.hasOwn(DIFFICULTIES, raw.difficulty)) out.difficulty = raw.difficulty;
  if (Number.isInteger(raw.best) && raw.best > 0 && raw.best < 10000) out.best = raw.best;
  out.tutorial = raw.tutorial === true;
  if (Array.isArray(raw.seen)) out.seen = raw.seen.filter((s) => typeof s === "string").slice(0, 60);
  for (const isle of ISLES) {
    const s = raw.stars?.[isle.id];
    if (!Number.isInteger(s) || s < 1 || s > 3) break;
    out.stars[isle.id] = s;
  }
  return out;
}
export const clearedCount = (p) => Object.keys(p.stars).length;
export const isleOpen = (p, index) => index <= clearedCount(p);
// Wardens unlock with the isle you are allowed to enter; endless uses the same pool.
export const wardenTier = (p) => Math.min(ISLES.length, clearedCount(p) + 1);
export function recordWin(p, id, stars) {
  return sanitizeProgress({ ...p, stars: { ...p.stars, [id]: Math.max(p.stars[id] || 0, stars) } });
}
