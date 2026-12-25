import { World } from "./sim/world.js";
import { WARDENS, WARDEN_KEYS, SPELLS, ISLES, ENDLESS, BIOMES, FOES } from "./sim/data.js";
import { SAVE_KEY, freshProgress, sanitizeProgress, recordWin, wardenTier, clearedCount } from "./sim/progress.js";
import { Stage, MARK } from "./render/stage.js";
import { AudioEngine, loadSettings, saveSettings } from "./audio/engine.js";
import { UI } from "./ui/ui.js";

const STEP = 1 / 60;
const settings = loadSettings();
const audio = new AudioEngine(settings);
let progress = freshProgress();
try {
  progress = sanitizeProgress(JSON.parse(localStorage.getItem(SAVE_KEY)));
} catch {
  // Corrupt or blocked storage: start fresh, play still works.
}
const save = () => {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(progress));
  } catch {
    ui.toast("浏览器不允许保存，进度只在本次有效");
  }
};

const canvas = document.querySelector("#view");
// "auto" resolves to a concrete tier that the frame-time watcher may lower.
const gfx = { get quality() { return settings.quality === "auto" ? auto.tier : settings.quality; }, get lens() { return settings.lens; }, get shake() { return settings.shake; }, get numbers() { return settings.numbers; } };
const auto = { tier: matchMedia("(pointer: coarse)").matches ? "mid" : "high", slow: 0, seen: 0 };
const stage = new Stage(canvas, gfx);
stage.sound = (name, x) => audio.play(name, { x });
stage.label = (o) => ui.float(o, (x, y, z) => stage.project(x, y, z));

const game = {
  world: null, def: null, screen: "title", speed: 1, paused: false, menu: false, acc: 0,
  mode: {}, // { kind } | { tool } | { spell }
  hover: null, pointer: { x: 0, y: 0, inside: false }, selected: null, tutorial: -1,
};

// ---- flow -----------------------------------------------------------------

function showTitle() {
  game.screen = "title";
  game.paused = game.menu = false;
  setMode({});
  const at = Math.min(clearedCount(progress), ISLES.length - 1);
  const demo = new World(ISLES[at], { seed: ISLES[at].seed });
  dressDemo(demo);
  game.world = demo;
  stage.load(demo);
  const shot = { yaw: -0.12, pitch: 0.17, dist: 21, x: -6.2, z: 1 };
  Object.assign(stage.cam, shot, { cine: 1, gyaw: shot.yaw, gpitch: shot.pitch, gdist: shot.dist, gx: shot.x, gz: shot.z, lift: 2.6 });
  stage.terrain.u.uFlowA.value = 0;
  stage.sky.setNight(true);
  stage.sky.update(0, true);
  ui.title(progress);
  stage.setRange(null);
  audio.playMusic("title");
  audio.setIntensity(0);
  audio.setMuffled(false);
}
// A few wardens around the heart make the title scene feel inhabited.
function dressDemo(world) {
  world.dew = 1e5;
  const around = [...world.tiles].sort((a, b) => Math.hypot(a.x - world.heartTile.x, a.z - world.heartTile.z) - Math.hypot(b.x - world.heartTile.x, b.z - world.heartTile.z)).slice(7, 60);
  let i = 0;
  for (const k of ["volt", "dew", "cinder", "spore", "gale", "frost", "dawn", "stone", "tide", "thorn"])
    for (; i < around.length; ) {
      const t = around[i];
      i += 2;
      if (world.place(k, t).ok) break;
    }
  world.drain();
}

function start(id) {
  const def = id === "endless" ? { ...ENDLESS } : ISLES.find((d) => d.id === id);
  if (!def) return;
  const seed = id === "endless" ? 1 + Math.floor(Math.random() * 1e6) : def.seed;
  if (id === "endless") def.biome = BIOMES[seed % BIOMES.length];
  game.def = def;
  begin(def, seed);
}
function begin(def, seed) {
  const tier = wardenTier(progress);
  const world = new World(def, { seed, difficulty: progress.difficulty, unlocked: tier });
  Object.assign(game, { world, screen: "play", paused: false, menu: false, acc: 0, selected: null, tutorial: -1 });
  setMode({});
  stage.cam.cine = 0;
  stage.cam.lift = 0;
  stage.framed = false;
  stage.load(world);
  ui.buildHud(world, tier);
  setSpeed(1);
  ui.banner(def.name, def.story);
  audio.playMusic("day");
  audio.setMuffled(false);
  if (def.id === "moss" && !progress.tutorial) guide(0);
}

function finish(won, stars = 0) {
  setMode({});
  game.screen = "result";
  const { world, def } = game;
  const endless = def.id === "endless";
  const before = wardenTier(progress);
  let best = false;
  if (won) progress = recordWin(progress, def.id, stars);
  if (endless && world.night - 1 > progress.best) {
    progress.best = world.night - 1;
    best = true;
  }
  save();
  const after = wardenTier(progress);
  const unlocked = WARDEN_KEYS.filter((k) => WARDENS[k].unlock > before && WARDENS[k].unlock <= after);
  audio.stinger(won ? "victory" : "defeat");
  const token = world;
  setTimeout(() => {
    if (game.world !== token || game.screen !== "result") return;
    ui.guide(null);
    ui.result({ won, stars, world, unlocked, endless, best, next: won ? ISLES[ISLES.indexOf(def) + 1] : null });
    if (won) for (let i = 0; i < stars; i++) setTimeout(() => audio.play("star", { index: i }), 260 + i * 230);
  }, won ? 2200 : 1500);
}

// ---- modes and actions ----------------------------------------------------

function setMode(mode) {
  game.mode = mode;
  if (mode.kind || mode.tool || mode.spell) select(null);
  refreshHints();
}
function refreshHints() {
  if (!stage.terrain) return;
  const { world, mode } = game;
  if (mode.kind) stage.terrain.setMarks((t) => (!t.w && !t.ob && !world.island.gates.includes(t.i) && t.i !== world.island.heart && (t.kind === "land" || mode.kind === "tide") ? MARK.ok : 0));
  else stage.terrain.setMarks(null);
  hint();
}
function hint() {
  const { world, mode, hover } = game;
  if (!stage.terrain || game.screen !== "play") {
    stage.setGhost(null);
    return;
  }
  stage.setAim(0, 0, 0);
  if (game.lastHover !== undefined && game.lastHover !== hover?.tile?.i) refreshMark(game.lastHover);
  const t = game.pointer.inside ? hover?.tile : null;
  game.lastHover = t?.i;
  if (mode.kind && t) {
    const ok = world.canPlace(mode.kind, t);
    stage.setGhost(mode.kind, t, ok.ok);
    stage.setRange(t, world.statsFor(mode.kind, 1, -1, t).range);
    stage.terrain.mark(t.i, ok.ok ? MARK.hover : MARK.bad);
  } else {
    stage.setGhost(null);
    if (game.selected) stage.setRange(world.tiles[game.selected.tile], game.selected.s.range);
    else stage.setRange(null);
    if (mode.tool && t) stage.terrain.mark(t.i, world.canTerraform(t, mode.tool === "up" ? 1 : -1).ok ? MARK.pick : MARK.bad);
    else if (mode.spell && game.pointer.inside && hover) stage.setAim(hover.x, hover.z, SPELLS[mode.spell].radius, mode.spell === "star" ? 0xffd98a : 0x8fd8ff);
    else if (t && (t.w || t.ob)) stage.terrain.mark(t.i, MARK.hover);
  }
}
function refreshMark(i) {
  const { world, mode } = game;
  const t = world.tiles[i];
  if (!t) return;
  stage.terrain.mark(i, mode.kind && !t.w && !t.ob && !world.island.gates.includes(i) && i !== world.island.heart && (t.kind === "land" || mode.kind === "tide") ? MARK.ok : 0);
}
function select(w) {
  if (game.selected === w) return;
  game.selected = w;
  stage.selected = w;
  if (game.screen === "play") ui.select(w);
  if (stage.terrain && game.world) stage.setRange(w ? game.world.tiles[w.tile] : null, w?.s.range);
}
function refuse(why) {
  audio.play("invalid");
  ui.toast(why);
  if (why === "露光不足") ui.poor();
}
function busy() {
  return game.screen !== "play" || game.menu || !["day", "night"].includes(game.world.phase);
}

function useAt(hit, warden, keep) {
  if (busy()) return;
  const { world, mode } = game;
  if (mode.spell) {
    const r = world.cast(mode.spell, hit.x, hit.z);
    if (!r.ok) return refuse(r.why);
    advance("spell");
    setMode({});
    return;
  }
  if (mode.kind) {
    // Tapping an existing warden while holding a seed selects it instead.
    if (hit.tile?.w) return setMode({}), select(world.wardenAt(hit.tile));
    if (!hit.tile) return setMode({});
    const r = world.place(mode.kind, hit.tile);
    if (!r.ok) return refuse(r.why);
    advance("place");
    drainEvents();
    if (!keep && world.dew < world.costOf(mode.kind)) setMode({});
    else refreshHints();
    return;
  }
  if (mode.tool) {
    if (!hit.tile) return setMode({});
    const r = world.terraform(hit.tile, mode.tool === "up" ? 1 : -1);
    if (!r.ok) return refuse(r.why);
    advance("terra");
    drainEvents();
    hint();
    return;
  }
  const w = warden || (hit.tile && world.wardenAt(hit.tile));
  if (w) {
    audio.play("click");
    select(w === game.selected ? null : w);
    if (game.selected) advance("select");
    return;
  }
  if (hit.tile?.ob) {
    if (game.confirmClear === hit.tile.i) {
      const r = world.clear(hit.tile);
      game.confirmClear = null;
      if (!r.ok) return refuse(r.why);
      drainEvents();
    } else {
      game.confirmClear = hit.tile.i;
      ui.toast(`再点一次清除障碍（${world.clearCost()} 露光）`);
    }
    return;
  }
  game.confirmClear = null;
  select(null);
}

function beginNight() {
  if (busy() || game.world.phase !== "day") return;
  if (!game.world.wardens.length) return refuse("先种下至少一株芽灵");
  setMode({});
  game.world.startNight();
  advance("night");
}
function setSpeed(v) {
  game.speed = v;
  ui.hud?.speed(v);
}
function togglePause(force) {
  if (game.screen !== "play") return;
  game.paused = force ?? !game.paused;
  ui.setPaused(game.paused);
  audio.setMuffled(game.paused);
}

const ui = new UI(document.querySelector("#ui"), {
  start: (id) => { audio.unlock(); audio.play("select"); start(id); },
  restart: () => begin(game.def, game.def.id === "endless" ? 1 + Math.floor(Math.random() * 1e6) : game.def.seed),
  home: showTitle,
  difficulty: (v) => { progress.difficulty = v; save(); audio.play("click"); },
  night: beginNight,
  pause: () => { audio.play("click"); togglePause(); },
  speed: (v) => { game.speed = v; audio.play("click"); },
  pick: (kind, e) => pickSeed(kind, e),
  tool: (t) => { audio.play("click"); setMode(game.mode.tool === t ? {} : { tool: t }); },
  spell: (id) => castOrAim(id),
  upgrade: (w, branch) => {
    const r = game.world.upgrade(w, branch);
    if (!r.ok) return refuse(r.why);
    drainEvents();
    advance("upgrade");
    ui.select(w);
    stage.setRange(game.world.tiles[w.tile], w.s.range);
  },
  sell: (w) => { select(null); game.world.sell(w); drainEvents(); },
  menu: (on) => { game.menu = on; if (game.screen === "play") audio.setMuffled(on || game.paused); if (!on) ui.escape = null; },
  setting: (k, v) => {
    settings[k] = v;
    saveSettings(settings);
    audio.applySettings();
    if (k === "quality" || k === "lens") applyQuality();
  },
}, settings);

function applyQuality() {
  stage.applyQuality();
  document.documentElement.classList.toggle("lg-lite", gfx.quality === "low");
}
function pickSeed(kind, e) {
  if (busy()) return;
  audio.unlock();
  if (game.mode.kind === kind && e?.type !== "drag") {
    audio.play("click");
    return setMode({});
  }
  audio.play("select");
  setMode({ kind });
  if (game.world.dew < game.world.costOf(kind)) ui.poor();
  // Press-and-drag from the tray also plants on release.
  if (e?.pointerId !== undefined) game.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, kind, far: false };
}
function castOrAim(id) {
  if (busy()) return;
  const w = game.world;
  if (w.phase !== "night") return refuse("夜歌只能在夜里吟唱");
  if (w.spells[id] > 0) return refuse(`${SPELLS[id].name}还在冷却`);
  if (id === "lull") {
    w.cast("lull");
    return;
  }
  audio.play("select");
  setMode(game.mode.spell === id ? {} : { spell: id });
}

// ---- events from the rules ------------------------------------------------

function drainEvents() {
  const { world } = game;
  const list = world.drain();
  if (!list.length) return;
  stage.events(list);
  if (game.screen === "title") return;
  for (const e of list) {
    if (e.type === "night") {
      ui.banner(`第 ${e.night} 夜`, world.plan.some((s) => s.boss) ? "有什么庞然大物正在靠近" : "锈潮来了");
      audio.playMusic("night");
      refreshHints();
    } else if (e.type === "spawn" && e.boss) {
      ui.banner(FOES[e.f.type].name, FOES[e.f.type].desc.split("。")[1] + "。");
      audio.playMusic("boss");
    } else if (e.type === "dawn") {
      setMode({});
      select(null);
      audio.playMusic("day");
      audio.setIntensity(0);
      setTimeout(() => {
        if (game.world !== world || world.phase !== "dawn") return;
        ui.gifts(world, e.income, (id) => {
          audio.play("relic");
          world.pickRelic(id);
          ui.closeOverlay();
          drainEvents();
          refreshHints();
          if (game.tutorial >= 0) guide(game.tutorial);
        });
      }, 1500);
    } else if (e.type === "won") finish(true, e.stars);
    else if (e.type === "lost") finish(false);
    else if (e.type === "fall" && game.selected === e.w) select(null);
    else if (["place", "sell", "fall", "terraform", "clear", "ley", "day"].includes(e.type)) refreshHints();
  }
}

// ---- first-isle guide -----------------------------------------------------

const GUIDE = [
  ["place", "先选下方的 <b>棘弩</b>，种在敌人会经过的发光小路旁边。种在高处射得更远。"],
  ["place", "再种一株 <b>露铃</b>，它在夜里会产出露光。放在后方就好。"],
  ["terra", "试试左下的 <b>抬升</b>：抬高路上的一块地两次，敌人就得绕路。绕得越久，你打得越多。"],
  ["night", "准备好了就按 <b>入夜</b>。布阵没有时间限制。"],
  ["spell", "敌人聚成一团时，用右下的 <b>星坠</b> 砸它们。"],
  ["select", "点一下已经种下的 <b>芽灵</b>，可以升级它；三级时能选择两种进化之一。"],
];
function guide(i) {
  game.tutorial = i;
  if (i >= GUIDE.length) {
    game.tutorial = -1;
    progress.tutorial = true;
    save();
    ui.guide(null);
    return;
  }
  ui.guide(GUIDE[i][1], `${i + 1} / ${GUIDE.length}`, () => guide(GUIDE.length));
}
function advance(what) {
  const i = game.tutorial;
  if (i < 0) return;
  if (GUIDE[i][0] === what) guide(i + 1);
  else if (what === "night" && i < 3) guide(4);
}

// ---- input ----------------------------------------------------------------

const touches = new Map();
let press = null;
let pinch = null;
function track(e) {
  const r = canvas.getBoundingClientRect();
  game.pointer.x = e.clientX - r.left;
  game.pointer.y = e.clientY - r.top;
  game.pointer.inside = true;
}
function rehover() {
  if (game.screen !== "play" || !game.pointer.inside) return;
  game.hover = stage.pick(game.pointer.x, game.pointer.y);
  hint();
}
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
canvas.addEventListener("pointerdown", (e) => {
  audio.unlock();
  if (game.screen !== "play") return;
  canvas.setPointerCapture(e.pointerId);
  touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (touches.size === 2) {
    const [a, b] = [...touches.values()];
    pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), a: Math.atan2(b.y - a.y, b.x - a.x), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    press = null;
    return;
  }
  track(e);
  press = { id: e.pointerId, button: e.button, x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, moved: false, touch: e.pointerType === "touch" };
  rehover();
});
canvas.addEventListener("pointermove", (e) => {
  if (game.screen !== "play") return;
  if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && touches.size === 2) {
    const [a, b] = [...touches.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    const an = Math.atan2(b.y - a.y, b.x - a.x);
    const x = (a.x + b.x) / 2;
    const y = (a.y + b.y) / 2;
    stage.zoom(pinch.d / d);
    stage.pan(x - pinch.x, y - pinch.y);
    stage.cam.gyaw += Math.atan2(Math.sin(an - pinch.a), Math.cos(an - pinch.a));
    pinch = { d, a: an, x, y };
    return;
  }
  track(e);
  if (press && press.id === e.pointerId) {
    const dx = e.clientX - press.lx;
    const dy = e.clientY - press.ly;
    press.lx = e.clientX;
    press.ly = e.clientY;
    if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > (press.touch ? 12 : 6)) press.moved = true;
    if (press.moved) {
      if (press.button === 2) stage.orbit(dx, dy);
      else if (press.button === 1 || (press.touch && !game.mode.kind && !game.mode.spell) || (!game.mode.kind && !game.mode.tool && !game.mode.spell)) stage.pan(dx, dy);
    }
  }
  game.needHover = true;
});
function endPointer(e, cancelled) {
  touches.delete(e.pointerId);
  if (pinch) {
    if (touches.size < 2) pinch = null;
    press = null;
    return;
  }
  if (!press || press.id !== e.pointerId) return;
  const p = press;
  press = null;
  if (cancelled || game.screen !== "play") return;
  track(e);
  if (p.button === 2) {
    if (!p.moved) { setMode({}); select(null); }
    return;
  }
  if (p.button !== 0) return;
  const aiming = p.touch && (game.mode.kind || game.mode.spell);
  if (p.moved && !aiming) return;
  const hit = stage.pick(game.pointer.x, game.pointer.y);
  useAt(hit, game.mode.kind || game.mode.tool ? null : stage.pickWarden(game.pointer.x, game.pointer.y), e.shiftKey);
  if (p.touch) game.pointer.inside = false, hint();
}
canvas.addEventListener("pointerup", (e) => endPointer(e, false));
canvas.addEventListener("pointercancel", (e) => endPointer(e, true));
canvas.addEventListener("pointerleave", () => { if (!press) { game.pointer.inside = false; hint(); } });
canvas.addEventListener("wheel", (e) => { e.preventDefault(); if (game.screen === "play") stage.zoom(Math.exp(e.deltaY * 0.0011)); }, { passive: false });

window.addEventListener("pointermove", (e) => {
  const d = game.drag;
  if (!d || d.id !== e.pointerId) return;
  if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 26) d.far = true;
  if (d.far) { track(e); game.needHover = true; }
});
window.addEventListener("pointerup", (e) => {
  const d = game.drag;
  if (!d || d.id !== e.pointerId) return;
  game.drag = null;
  if (!d.far) return;
  const over = document.elementFromPoint(e.clientX, e.clientY);
  if (over !== canvas) return setMode({});
  track(e);
  const hit = stage.pick(game.pointer.x, game.pointer.y);
  if (hit.tile) useAt(hit, null, false);
  setMode({});
});

const held = new Set();
window.addEventListener("keyup", (e) => held.delete(e.code));
window.addEventListener("blur", () => held.clear());
window.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === "KeyM" && !e.repeat) {
    settings.muted = !settings.muted;
    saveSettings(settings);
    audio.applySettings();
    ui.toast(settings.muted ? "已静音" : "声音已打开");
    return;
  }
  if (e.code === "Escape") {
    if (ui.modalEl && ui.escape) return ui.escape();
    if (game.screen !== "play") return;
    if (game.mode.kind || game.mode.tool || game.mode.spell || game.selected) { setMode({}); select(null); }
    else if (!busy()) ui.openSettings(true);
    return;
  }
  if (busy()) return;
  held.add(e.code);
  if (e.repeat) return;
  if (/^Digit\d$/.test(e.code)) {
    const k = WARDEN_KEYS[(Number(e.code[5]) + 9) % 10];
    if (game.world.kinds.includes(k)) pickSeed(k);
    else refuse("尚未解锁");
  } else if (e.code === "KeyR" || e.code === "KeyF") setMode(game.mode.tool === (e.code === "KeyR" ? "up" : "down") ? {} : { tool: e.code === "KeyR" ? "up" : "down" });
  else if (e.code === "KeyZ") castOrAim("star");
  else if (e.code === "KeyX") castOrAim("rain");
  else if (e.code === "KeyC") castOrAim("lull");
  else if (e.code === "KeyT") setSpeed((game.speed % 3) + 1);
  else if (e.code === "Space") {
    e.preventDefault();
    document.activeElement?.blur?.();
    if (game.world.phase === "day") beginNight();
    else togglePause();
  }
});
document.addEventListener("visibilitychange", () => {
  audio.suspend(document.hidden);
  if (document.hidden && game.screen === "play" && game.world.phase === "night" && !game.paused) togglePause(true);
});
window.addEventListener("resize", () => stage.resize());

// ---- main loop ------------------------------------------------------------

function watchSpeed(dt) {
  // Step quality down when the machine cannot keep up; never oscillate back.
  if (settings.quality !== "auto" || document.hidden || auto.tier === "low") return;
  auto.seen += dt;
  if (auto.seen < 4) return;
  auto.slow = auto.slow * 0.985 + (dt > 1 / 38 ? 0.015 : 0);
  if (auto.slow > 0.55) {
    auto.tier = auto.tier === "high" ? "mid" : "low";
    auto.slow = 0;
    auto.seen = 0;
    applyQuality();
  }
}
function advanceFrame(dt) {
  const { world } = game;
  if (!world) return;
  const running = game.screen !== "title" && !game.paused && !game.menu && world.phase === "night";
  let sdt = 0;
  if (running) {
    game.acc = Math.min(game.acc + dt * game.speed, STEP * 12);
    while (game.acc >= STEP && world.phase === "night") {
      world.step(STEP);
      game.acc -= STEP;
      sdt += STEP;
    }
    const H = world.foes.reduce((s, f) => s + FOES[f.type].threat, 0);
    audio.setIntensity(world.foes.some((f) => f.boss) ? 1 : Math.min(1, H / 34 + (world.heart < world.heartMax * 0.4 ? 0.3 : 0)));
  } else if (!["night"].includes(world.phase) || game.screen === "title") sdt = dt; // idle animation still plays
  drainEvents();
  if (game.screen === "play") {
    const pan = 620 * dt;
    if (held.has("KeyW") || held.has("ArrowUp")) stage.pan(0, pan);
    if (held.has("KeyS") || held.has("ArrowDown")) stage.pan(0, -pan);
    if (held.has("KeyA") || held.has("ArrowLeft")) stage.pan(pan, 0);
    if (held.has("KeyD") || held.has("ArrowRight")) stage.pan(-pan, 0);
    if (held.has("KeyQ")) stage.cam.gyaw += dt * 1.5;
    if (held.has("KeyE")) stage.cam.gyaw -= dt * 1.5;
    if (game.needHover) { game.needHover = false; rehover(); }
    ui.sync(world, game.mode);
  }
  stage.frame(dt, sdt);
  ui.tick(dt);
}
let last = 0;
function loop(now) {
  // The first callback can carry a timestamp from before `last` was taken.
  const raw = Math.min(0.25, Math.max(0, (now - last) / 1000));
  last = now;
  watchSpeed(raw);
  advanceFrame(Math.min(raw, 0.05));
}

(async () => {
  const loading = document.querySelector("#loading");
  const bar = loading.querySelector(".load-bar i");
  try {
    await stage.build(async (k) => {
      bar.style.width = k * 100 + "%";
      await new Promise((r) => setTimeout(r));
    });
    ui.portraits = stage.portraits;
    showTitle();
    applyQuality();
    stage.frame(0.016, 0);
    last = performance.now();
    stage.renderer.setAnimationLoop(loop);
    loading.classList.add("done");
    setTimeout(() => loading.remove(), 1000);
    window.ready = true;
  } catch (error) {
    console.error(error);
    loading.querySelector("p").textContent = "这台设备无法启动 3D 画面（需要 WebGL 2）。请更新浏览器或显卡驱动后再试。";
  }
})();

// Development hooks for the automated browser tests; stripped from builds.
if (import.meta.env.DEV) window.skyroot = { game, stage, ui, audio, settings, auto, start, begin, advanceFrame, drainEvents, setMode, useAt, select, getProgress: () => progress, setProgress: (p) => { progress = sanitizeProgress(p); }, stop: () => stage.renderer.setAnimationLoop(null), ISLES };
