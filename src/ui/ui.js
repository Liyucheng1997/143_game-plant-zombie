import "./ui.css";
import { WARDENS, WARDEN_KEYS, FOES, RELICS, SPELLS, ELEMENTS, REACTIONS, ISLES, ENDLESS, DIFFICULTIES, LEVEL_POWER } from "../sim/data.js";
import { previewNight } from "../sim/waves.js";
import { isleOpen, clearedCount, wardenTier } from "../sim/progress.js";
import { BIOME_LOOK } from "../render/models/props.js";

const P = {
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.600-7 10-7 10z"/>',
  dew: '<path d="M12 3s6 6.500 6 11a6 6 0 0 1-12 0c0-4.500 6-11 6-11z"/>',
  pause: '<path d="M9 5v14M15 5v14"/>', play: '<path d="M8 5l11 7-11 7z"/>',
  gear: '<circle cx="12" cy="12" r="3.200"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.100 2.100M16.300 16.300l2.100 2.100M18.400 5.600l-2.100 2.100M7.700 16.300l-2.100 2.100"/>',
  up: '<path d="M4 17l8-4 8 4-8 4zM12 9V2.500M9 5.500l3-3 3 3"/>', down: '<path d="M4 17l8-4 8 4-8 4zM12 2.500V9M9 6l3 3 3-3"/>',
  star: '<path d="M14 3l1.600 4.600L20 9l-4.400 1.600L14 15l-1.600-4.400L8 9l4.400-1.400zM9 14l-6 7M6.500 11.500l-3 3.500"/>',
  rain: '<path d="M7 14a4 4 0 1 1 1-7.900A5 5 0 0 1 17.500 8 3 3 0 0 1 17 14zM8 17l-1 3M12 17l-1 3M16 17l-1 3"/>',
  lull: '<path d="M7 3h10M7 21h10M8 3c0 5 8 6 8 9s-8 4-8 9M16 3c0 5-8 6-8 9s8 4 8 9"/>',
  book: '<path d="M5 4h6a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H5zM19 4h-4a2 2 0 0 0-2 2"/><path d="M13 20a2 2 0 0 1 2-2h4V4"/>',
  home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',
};
const ic = (name) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${P[name]}</svg>`;
const hex = (n) => "#" + n.toString(16).padStart(6, "0");
const el = (html) => {
  const t = document.createElement("template");
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
};
const stars = (n) => `<span class="st" aria-label="${n} 星">${"★".repeat(n)}<s>${"★".repeat(3 - n)}</s></span>`;
const fmt = (n) => (n >= 10 ? Math.round(n) : Math.round(n * 10) / 10);

// All DOM lives here. The game passes `act` callbacks; UI never mutates rules directly.
export class UI {
  constructor(root, act, settings) {
    this.root = root;
    this.act = act;
    this.settings = settings;
    this.labels = document.querySelector("#labels");
    this.pool = [];
    this.portraits = {};
    this.hud = null;
  }

  // ---- floating text ----------------------------------------------------
  float(o, project) {
    if (this.pool.length > 46) return;
    // One reaction name per spot is enough, however many foes it caught.
    if (o.tag && this.pool.some((p) => p.o.tag === o.tag && p.t < 0.55 && Math.hypot(p.o.x - o.x, p.o.z - o.z) < 2.6)) return;
    const e = document.createElement("span");
    e.className = `fl${o.tag ? " tag" : ""}${o.big ? " big" : ""}${o.dew ? " dew" : ""}`;
    e.textContent = o.text;
    e.style.color = o.color;
    if (o.size) e.style.fontSize = 15 * o.size + "px";
    this.labels.append(e);
    this.pool.push({ e, o, t: 0, life: o.tag ? 1.05 : o.big ? 1.4 : 0.8, project });
  }
  tick(dt) {
    this.pool = this.pool.filter((p) => {
      p.t += dt;
      const k = p.t / p.life;
      if (k >= 1) { p.e.remove(); return false; }
      const s = p.project(p.o.x, p.o.y + k * 0.7, p.o.z);
      const pop = k < 0.14 ? 0.5 + (k / 0.14) * 0.65 : 1.15 - Math.min(0.15, (k - 0.14) * 1.2);
      p.e.style.transform = `translate(${s.x}px,${s.y}px) translate(-50%,-50%) scale(${pop})`;
      p.e.style.opacity = k > 0.65 ? (1 - k) / 0.35 : 1;
      return true;
    });
  }

  // ---- title ------------------------------------------------------------
  title(progress) {
    this.clear();
    const open = clearedCount(progress);
    const card = (def, i) => {
      const L = BIOME_LOOK[def.biome || "star"];
      const endless = def === ENDLESS;
      const can = endless ? open >= 2 : isleOpen(progress, i);
      return `<button class="isle" data-isle="${def.id}" ${can ? "" : "disabled"} style="--a:${hex(L.night.mid)};--b:${hex(L.ground[1])};--c:${hex(L.heart[1])}">
        <h2>${def.name}</h2><p>${can ? def.sub : endless ? "通关潮镜屿后开放" : "先守住上一座岛"}</p>
        <div class="meta"><span>${endless ? (progress.best ? `最佳 第 ${progress.best} 夜` : "随机地形") : def.nights + " 夜"}</span>${endless ? "" : stars(progress.stars[def.id] || 0)}</div></button>`;
    };
    const s = el(`<section class="screen title">
      <div><h1>浮屿夜歌</h1>
        <p class="sub">白天，抬升土地，种下芽灵。<br>夜里，锈潮会顺着你留下的路走来。守住心树，等到天亮。</p>
        <nav><div class="lg-seg" data-diff role="group" aria-label="难度"><span class="thumb"></span>${Object.entries(DIFFICULTIES).map(([k, d]) => `<button data-v="${k}" title="${d.desc}">${d.name}</button>`).join("")}</div>
          <button class="lg-pill" data-codex>${ic("book")}图鉴</button><button class="lg-pill" data-settings>${ic("gear")}设置</button></nav></div>
      <div class="isles">${[...ISLES.map(card), card(ENDLESS, 5)].join("")}</div></section>`);
    this.root.append(s);
    this.seg(s.querySelector("[data-diff]"), progress.difficulty, (v) => this.act.difficulty(v));
    s.querySelectorAll("[data-isle]").forEach((b) => (b.onclick = () => this.act.start(b.dataset.isle)));
    s.querySelector("[data-codex]").onclick = () => this.codex(progress);
    s.querySelector("[data-settings]").onclick = () => this.openSettings(false);
  }
  clear() {
    this.root.replaceChildren();
    this.hud = null;
    this.selPanel = null;
    this.modalEl = null;
    this.guideEl = null;
    this.toastEl = null;
    this.tipEl = null;
  }
  seg(node, value, fn) {
    const thumb = node.querySelector(".thumb");
    const set = (v, silent) => {
      node.querySelectorAll("button").forEach((b) => {
        const on = b.dataset.v === String(v);
        b.classList.toggle("on", on);
        b.setAttribute("aria-pressed", on);
        if (on) requestAnimationFrame(() => { thumb.style.left = b.offsetLeft + "px"; thumb.style.width = b.offsetWidth + "px"; });
      });
      if (!silent) fn(v);
    };
    node.querySelectorAll("button").forEach((b) => (b.onclick = () => set(b.dataset.v)));
    set(value, true);
    return (v) => set(v, true);
  }

  // ---- HUD --------------------------------------------------------------
  buildHud(world, tier) {
    this.clear();
    this.world = world;
    this.tier = tier;
    const h = (this.hud = {});
    const cards = WARDEN_KEYS.map((k, i) => {
      const d = WARDENS[k];
      const lock = !world.kinds.includes(k);
      return `<button class="seedcard ${lock ? "lock" : ""}" data-kind="${k}" ${lock ? "disabled" : ""} style="--el:${hex(ELEMENTS[d.element].color)}" aria-label="${d.name}，${d.cost} 露光${lock ? "，未解锁" : ""}">
        <span class="key">${lock ? "" : (i + 1) % 10}</span><img src="${this.portraits[k]}" alt="" draggable="false"><span class="nm">${lock ? "未解锁" : d.name}</span><span class="cost num">${lock ? "" : d.cost}</span></button>`;
    }).join("");
    const spells = Object.entries(SPELLS).map(([k, s]) => `<button class="spell" data-spell="${k}" aria-label="夜歌 ${s.name}"><kbd>${s.key}</kbd>${ic(k)}<span>${s.name}</span><div class="cd" hidden><b class="num"></b></div></button>`).join("");
    this.root.append(
      el(`<div class="top"><div class="vitals">
        <div class="lg-card vital heart" title="心树生命">${ic("heart")}<b class="num"></b><div class="lg-meter"><i></i></div></div>
        <div class="lg-card vital dew" title="露光">${ic("dew")}<b class="num"></b><small>露光</small></div></div>
        <div class="center-top"><div class="lg-card night-chip"><b></b><small></small><div class="lg-meter" hidden><i></i></div></div><div class="boss" hidden><b></b><div class="lg-meter"><i></i></div></div></div>
        <div class="sys"><div class="lg-seg" data-speed role="group" aria-label="速度"><span class="thumb"></span><button data-v="1">1×</button><button data-v="2">2×</button><button data-v="3">3×</button></div>
          <button class="lg-pill icon" data-pause aria-label="暂停">${ic("pause")}</button><button class="lg-pill icon" data-menu aria-label="菜单与设置">${ic("gear")}</button></div></div>`),
      el('<div class="relics hit"></div>'),
      el(`<div class="dock"><div class="lg-card tools"><button class="tool" data-tool="up" aria-label="抬升地块">${ic("up")}<span>抬升</span><small class="num"></small></button><button class="tool" data-tool="down" aria-label="降低地块">${ic("down")}<span>降低</span><small class="num"></small></button></div>
        <div class="lg-card tray">${cards}</div><div class="lg-card spells">${spells}</div></div>`),
      el(`<div class="dusk"><div class="lg-card preview"><h3></h3><div class="foes"></div></div><button class="go">入夜</button></div>`),
    );
    const $ = (q) => this.root.querySelector(q);
    Object.assign(h, {
      heart: $(".heart b"), heartBar: $(".heart i"), heartBox: $(".vital.heart"), dew: $(".dew b"), dewBox: $(".vital.dew"),
      night: $(".night-chip b"), nightSub: $(".night-chip small"), nightBar: $(".night-chip .lg-meter"), boss: $(".boss"), dusk: $(".dusk"), foes: $(".foes"), preview: $(".preview h3"), relics: $(".relics"), pause: $("[data-pause]"),
      cards: [...this.root.querySelectorAll(".seedcard:not(.lock)")], tools: [...this.root.querySelectorAll(".tool")], spells: [...this.root.querySelectorAll(".spell")], last: {},
    });
    h.speed = this.seg($("[data-speed]"), 1, (v) => this.act.speed(Number(v)));
    $(".go").onclick = () => this.act.night();
    h.pause.onclick = () => this.act.pause();
    $("[data-menu]").onclick = () => this.openSettings(true);
    for (const c of h.cards) {
      const k = c.dataset.kind;
      c.addEventListener("pointerdown", (e) => { e.preventDefault(); this.act.pick(k, e); });
      c.addEventListener("click", (e) => { if (e.detail === 0) this.act.pick(k, e); }); // keyboard activation
      this.hover(c, () => this.wardenTip(k));
    }
    for (const t of h.tools) {
      t.onclick = () => this.act.tool(t.dataset.tool);
      this.hover(t, () => `<h4>${t.dataset.tool === "up" ? "抬升地块" : "降低地块"}</h4><p>相邻地块高差超过 1 级，地面敌人就走不过去。用它改道、筑墙。芽灵脚下的土地也能抬高，每级射程 +0.22、伤害 +6%。</p>`);
    }
    for (const s of h.spells) {
      const d = SPELLS[s.dataset.spell];
      s.onclick = () => this.act.spell(s.dataset.spell);
      this.hover(s, () => `<h4>夜歌 · ${d.name}</h4><p>${d.desc}。冷却 ${d.cd} 秒。</p>`);
    }
    this.preview();
    this.sync(world, {});
  }
  hover(node, html) {
    node.addEventListener("pointerenter", (e) => {
      if (e.pointerType === "touch") return;
      this.tipEl?.remove();
      const tip = (this.tipEl = el(`<div class="lg-card hi tip lg-rise">${html()}</div>`));
      this.root.append(tip);
      const r = node.getBoundingClientRect();
      const below = r.top < innerHeight / 2;
      tip.style.left = Math.max(10, Math.min(innerWidth - tip.offsetWidth - 10, r.left + r.width / 2 - tip.offsetWidth / 2)) + "px";
      tip.style.top = (below ? r.bottom + 10 : r.top - tip.offsetHeight - 14) + "px";
    });
    node.addEventListener("pointerleave", () => { this.tipEl?.remove(); this.tipEl = null; });
  }
  wardenTip(k) {
    const d = WARDENS[k];
    const e = ELEMENTS[d.element];
    const n = this.world?.wardens.filter((w) => w.kind === k).length || 0;
    return `<h4>${d.name}<span class="elem" style="--el:${hex(e.color)}">${e.name}</span></h4><p>${d.desc}</p><div class="stats">${this.statLine(k)}</div>${n ? `<p>已种 ${n} 株。同一种越多越贵，混种更划算。</p>` : ""}`;
  }
  statLine(k, s = null) {
    const d = WARDENS[k];
    const dmg = s ? s.dmg : d.dmg;
    const range = s ? s.range : d.range;
    const rate = (s ? s.rate / s.haste : d.rate) || 1;
    const out = [];
    if (dmg) out.push(`伤害 <b>${fmt(dmg)}</b>`, `每秒 <b>${fmt(1 / rate)}</b> 次`);
    if (k === "dew") out.push(`产量 <b>${d.yield}</b> / ${d.rate} 秒`);
    else out.push(`射程 <b>${fmt(range)}</b>`);
    out.push(`生命 <b>${Math.round(s ? s.hp : d.hp)}</b>`);
    return out.map((x) => `<span>${x}</span>`).join("");
  }
  preview() {
    const { world, hud } = this;
    const list = previewNight(world.plan);
    const merged = new Map();
    for (const p of list) {
      const m = merged.get(p.type) || { count: 0, elite: 0, gates: new Set() };
      m.count += p.count;
      m.elite += p.elite;
      m.gates.add(p.gate);
      merged.set(p.type, m);
    }
    const gates = new Set(list.map((p) => p.gate)).size;
    hud.preview.innerHTML = `<span>今夜来敌</span><small>${gates > 1 ? gates + " 处裂隙" : "1 处裂隙"}</small>`;
    hud.foes.replaceChildren(...[...merged].sort((a, b) => FOES[b[0]].threat - FOES[a[0]].threat).map(([type, m]) => {
      const b = el(`<button class="${FOES[type].boss ? "boss-ic" : m.elite ? "elite" : ""}" aria-label="${FOES[type].name} ${m.count} 只"><img src="${this.portraits[type]}" alt=""><b class="num">${m.count}</b></button>`);
      this.hover(b, () => `<h4>${FOES[type].name}</h4><p>${FOES[type].desc}</p>${m.elite ? `<p>其中 ${m.elite} 只精英：更大、更硬，奖励更多。</p>` : ""}`);
      return b;
    }));
  }
  relics() {
    const { world, hud } = this;
    hud.relics.replaceChildren(...world.relics.map((id) => {
      const b = el(`<button aria-label="${RELICS[id].name}">${RELICS[id].icon}</button>`);
      this.hover(b, () => `<h4>${RELICS[id].name}</h4><p>${RELICS[id].desc}</p>`);
      return b;
    }));
  }
  sync(world, mode) {
    const h = this.hud;
    if (!h) return;
    const L = h.last;
    const put = (key, value, fn) => { if (L[key] !== value) { fn(value, L[key]); L[key] = value; } };
    put("heart", world.heart + "/" + world.heartMax, () => { h.heart.textContent = world.heart; h.heartBar.style.width = (100 * world.heart) / world.heartMax + "%"; });
    put("dew", Math.floor(world.dew), (v, old) => { h.dew.textContent = v; if (v > old + 4) this.pulse(h.dewBox, "bump"); });
    const night = world.phase === "night";
    put("phase", world.phase + world.night, () => {
      h.night.textContent = `${night ? "第" : "第"} ${world.night} ${night ? "夜" : "日"}`;
      h.nightSub.textContent = world.def.nights === Infinity ? "无尽漂流" : `${world.def.name} · 共 ${world.def.nights} 夜`;
      h.dusk.hidden = world.phase !== "day";
      h.nightBar.hidden = !night;
      if (world.phase === "day") { this.preview(); this.relics(); }
    });
    if (night) {
      const total = world.plan.length;
      const left = total - world.planAt + world.foes.length;
      put("wave", left, () => { h.nightBar.firstElementChild.style.width = Math.max(0, 100 * (1 - left / Math.max(total, left))) + "%"; h.nightSub.textContent = `剩余 ${left}`; });
    }
    const boss = world.foes.find((f) => f.boss);
    put("bossId", boss?.id ?? 0, () => { h.boss.hidden = !boss; if (boss) h.boss.firstElementChild.textContent = FOES[boss.type].name; });
    if (boss) put("bossHp", Math.round((boss.hp / boss.maxHp) * 200), (v) => (h.boss.querySelector("i").style.width = v / 2 + "%"));
    for (const c of h.cards) {
      const k = c.dataset.kind;
      const cost = world.costOf(k);
      put("c" + k, cost, (v) => (c.querySelector(".cost").textContent = v));
      put("p" + k, world.dew < cost, (v) => c.classList.toggle("poor", v));
      put("o" + k, mode.kind === k, (v) => { c.classList.toggle("on", v); c.setAttribute("aria-pressed", v); });
    }
    for (const t of h.tools) {
      put("t" + t.dataset.tool, mode.tool === t.dataset.tool, (v) => t.classList.toggle("on", v));
      put("tc" + t.dataset.tool, world.terraCost(), (v) => (t.querySelector("small").textContent = v));
    }
    for (const s of h.spells) {
      const id = s.dataset.spell;
      const cd = world.spells[id];
      const max = SPELLS[id].cd * (1 - world.mods.spellCd);
      put("s" + id, cd > 0 ? Math.ceil(cd * 5) : 0, () => {
        const box = s.querySelector(".cd");
        box.hidden = cd <= 0;
        box.style.setProperty("--p", (100 * cd) / max + "%");
        box.firstElementChild.textContent = Math.ceil(cd);
      });
      put("so" + id, mode.spell === id, (v) => s.classList.toggle("on", v));
      put("sf" + id, !night, (v) => s.classList.toggle("off", v));
    }
    if (this.selPanel) this.updateSelected();
  }
  pulse(node, cls) {
    node.classList.remove(cls);
    void node.offsetWidth;
    node.classList.add(cls);
  }
  poor() {
    if (this.hud) this.pulse(this.hud.dewBox, "no");
  }
  setPaused(on) {
    if (!this.hud) return;
    this.hud.pause.innerHTML = ic(on ? "play" : "pause");
    this.hud.pause.setAttribute("aria-label", on ? "继续" : "暂停");
  }

  // ---- selected warden --------------------------------------------------
  select(w) {
    this.selPanel?.remove();
    this.selPanel = null;
    this.selected = w;
    if (!w) return;
    const d = WARDENS[w.kind];
    const e = ELEMENTS[w.s.element];
    const cost = this.world.upgradeCost(w);
    const evo = w.evo >= 0 ? d.evo[w.evo] : null;
    const next = w.level === 1
      ? `<button class="up" data-up="0" data-cost="${cost}"><b>绽放到 2 级 <em class="num">${cost}</em></b><span>伤害 ×${LEVEL_POWER[1]}，生命 +40%，射程 +0.25，并治疗自身</span></button>`
      : w.level === 2 ? d.evo.map((x, i) => `<button class="up" data-up="${i}" data-cost="${cost}"><b>进化 · ${x.name} <em class="num">${cost}</em></b><span>${x.desc}</span></button>`).join("") : "";
    const p = (this.selPanel = el(`<aside class="lg-card hi sel lg-rise" aria-label="芽灵详情"><header><img src="${this.portraits[w.kind]}" alt=""><div><h3>${evo ? evo.name : d.name}<span class="pips">${[1, 2, 3].map((n) => `<i class="${n <= w.level ? "on" : ""}"></i>`).join("")}</span></h3><small>${d.title}</small> <span class="elem" style="--el:${hex(e.color)}">${e.name}</span></div></header>
      <div class="lg-meter hp"><i></i></div><div class="stats"></div>${evo ? `<p style="margin:9px 0 0;color:var(--text-2);line-height:1.6">${evo.desc}</p>` : ""}${next}
      <div class="row">${["thorn", "tide", "volt", "spore", "dawn", "frost"].includes(w.kind) && (w.kind !== "frost" || w.evo === 1) ? '<div class="lg-seg" data-mode role="group" aria-label="优先攻击"><span class="thumb"></span><button data-v="first">最前</button><button data-v="strong">最硬</button><button data-v="near">最近</button></div>' : "<span></span>"}<button class="lg-pill" data-sell></button></div></aside>`));
    this.root.append(p);
    p.querySelectorAll("[data-up]").forEach((b) => (b.onclick = () => this.act.upgrade(w, Number(b.dataset.up))));
    p.querySelector("[data-sell]").onclick = () => this.act.sell(w);
    const m = p.querySelector("[data-mode]");
    if (m) this.seg(m, w.mode, (v) => (w.mode = v));
    this.selLast = "";
    this.updateSelected();
  }
  updateSelected() {
    const w = this.selected;
    const p = this.selPanel;
    const key = [Math.round(w.hp), w.s.dmg, w.s.haste, w.s.range, Math.floor(this.world.dew / 5), this.world.sellValue(w), Math.round(w.dealt / 20)].join();
    if (key === this.selLast) return;
    this.selLast = key;
    p.querySelector(".hp i").style.width = (100 * w.hp) / w.maxHp + "%";
    p.querySelector(".stats").innerHTML = this.statLine(w.kind, { ...w.s, hp: w.hp }) + (w.dealt > 0 ? `<span>累计伤害 <b>${Math.round(w.dealt)}</b></span>` : "");
    p.querySelector("[data-sell]").textContent = `移除 +${this.world.sellValue(w)}`;
    p.querySelectorAll("[data-up]").forEach((b) => b.classList.toggle("poor", this.world.dew < Number(b.dataset.cost)));
  }

  // ---- messages ---------------------------------------------------------
  toast(text) {
    this.toastEl?.remove();
    const t = (this.toastEl = el('<div class="lg-card hi toast lg-rise" role="status"></div>'));
    t.textContent = text;
    this.root.append(t);
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => t.remove(), 1700);
  }
  banner(title, sub = "") {
    this.root.querySelector(".banner")?.remove();
    const b = el(`<div class="banner" role="status"><b>${title}</b><span>${sub}</span></div>`);
    this.root.append(b);
    setTimeout(() => b.remove(), 2900);
  }
  guide(html, step, onSkip) {
    this.guideEl?.remove();
    this.guideEl = null;
    if (!html) return;
    this.guideEl = el(`<div class="lg-card hi guide lg-rise" role="status"><span class="step num">${step}</span><p>${html}</p><button class="lg-pill">跳过</button></div>`);
    this.guideEl.querySelector("button").onclick = onSkip;
    this.root.append(this.guideEl);
  }

  // ---- overlays ---------------------------------------------------------
  overlay(node, { dismiss = null } = {}) {
    this.closeOverlay();
    this.modalEl = el('<section class="screen dim lg-rise"></section>');
    this.modalEl.append(node);
    if (dismiss) this.modalEl.addEventListener("click", (e) => { if (e.target === this.modalEl) dismiss(); });
    this.root.append(this.modalEl);
    node.querySelector("button")?.focus({ preventScroll: true });
  }
  closeOverlay() {
    this.modalEl?.remove();
    this.modalEl = null;
  }
  gifts(world, income, pick) {
    this.closeOverlay();
    const n = el(`<div class="gifts"><h2>天亮了</h2><p>心树凝出 ${income} 露光。选一份祝福带进下一夜。</p><div class="gift-row">${world.offer.map((id) => `<button class="lg-card hi gift ${RELICS[id].rare ? "is-accent" : ""}" data-id="${id}"><i>${RELICS[id].icon}</i><b>${RELICS[id].name}</b><span>${RELICS[id].desc}</span></button>`).join("")}</div></div>`);
    n.querySelectorAll("[data-id]").forEach((b) => (b.onclick = () => pick(b.dataset.id)));
    this.overlay(n);
  }
  result({ won, stars: got, world, unlocked, endless, best, next }) {
    const top = Object.entries(world.stats.dmg).sort((a, b) => b[1] - a[1])[0];
    const reacts = Object.values(world.stats.reactions).reduce((a, b) => a + b, 0);
    const n = el(`<div class="lg-card hi modal center"><h2>${won ? "长夜已尽" : "心树熄灭了"}</h2><p>${won ? `${world.def.name}的灯重新亮了起来。` : endless ? `你守过了 ${world.night - 1} 个夜晚${best ? "，这是新纪录" : ""}。` : `止步于第 ${world.night} 夜。换个地形，或试试元素组合。`}</p>
      ${won ? `<div class="result-stars">${[1, 2, 3].map((i) => (i <= got ? `<i style="animation-delay:${i * 0.22}s">★</i>` : "<s>★</s>")).join("")}</div>` : ""}
      <div class="tally"><div><b class="num">${world.stats.kills}</b><small>击败</small></div><div><b class="num">${reacts}</b><small>元素反应</small></div><div><b class="num">${world.heart}/${world.heartMax}</b><small>心树</small></div>${top ? `<div><b>${WARDENS[top[0]].name}</b><small>最佳输出</small></div>` : ""}</div>
      ${unlocked.length ? `<div class="unlock">${unlocked.map((k) => `<img src="${this.portraits[k]}" alt="">`).join("")}<span>新的芽灵加入：<b>${unlocked.map((k) => WARDENS[k].name).join("、")}</b></span></div>` : ""}
      <div class="actions">${next ? `<button class="lg-pill primary" data-next>前往${next.name}</button>` : ""}<button class="lg-pill ${next ? "" : "primary"}" data-again>再来一次</button><button class="lg-pill" data-home>回到群岛</button></div></div>`);
    n.querySelector("[data-next]")?.addEventListener("click", () => this.act.start(next.id));
    n.querySelector("[data-again]").onclick = () => this.act.restart();
    n.querySelector("[data-home]").onclick = () => this.act.home();
    this.overlay(n);
  }
  openSettings(inGame) {
    const s = this.settings;
    this.act.menu(true);
    const close = () => { this.closeOverlay(); this.act.menu(false); };
    const n = el(`<div class="lg-card hi modal"><h2>${inGame ? "暂停" : "设置"}</h2><div class="set">
      <label>音乐<input type="range" min="0" max="1" step="0.05" value="${s.music}" data-k="music"></label>
      <label>音效<input type="range" min="0" max="1" step="0.05" value="${s.sfx}" data-k="sfx"></label>
      <label>画质<div class="lg-seg" data-q><span class="thumb"></span><button data-v="auto">自动</button><button data-v="low">流畅</button><button data-v="mid">均衡</button><button data-v="high">精美</button></div></label>
      ${[["lens", "移轴景深"], ["shake", "镜头震动"], ["numbers", "伤害数字"]].map(([k, t]) => `<label>${t}<button class="sw ${s[k] ? "on" : ""}" data-s="${k}" role="switch" aria-checked="${s[k]}" aria-label="${t}"></button></label>`).join("")}</div>
      <div class="keys"><kbd>1</kbd>–<kbd>0</kbd> 选芽灵　<kbd>R</kbd><kbd>F</kbd> 抬升 / 降低　<kbd>Z</kbd><kbd>X</kbd><kbd>C</kbd> 夜歌　<kbd>空格</kbd> 入夜 / 暂停　<kbd>T</kbd> 变速<br>右键拖动旋转　中键或 <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 平移　滚轮缩放　<kbd>M</kbd> 静音　<kbd>Esc</kbd> 取消</div>
      <div class="actions"><button class="lg-pill primary" data-close>${inGame ? "继续" : "完成"}</button>${inGame ? `<button class="lg-pill" data-codex>${ic("book")}图鉴</button><button class="lg-pill" data-again>重新开始</button><button class="lg-pill" data-home>${ic("home")}回到群岛</button>` : ""}</div></div>`);
    n.querySelectorAll("[data-k]").forEach((i) => (i.oninput = () => this.act.setting(i.dataset.k, Number(i.value))));
    n.querySelectorAll("[data-s]").forEach((b) => (b.onclick = () => { const v = !this.settings[b.dataset.s]; b.classList.toggle("on", v); b.setAttribute("aria-checked", v); this.act.setting(b.dataset.s, v); }));
    n.querySelector("[data-close]").onclick = close;
    n.querySelector("[data-codex]")?.addEventListener("click", () => this.codex(null, () => this.openSettings(true)));
    n.querySelector("[data-again]")?.addEventListener("click", () => this.act.restart());
    n.querySelector("[data-home]")?.addEventListener("click", () => this.act.home());
    this.overlay(n, { dismiss: close });
    this.seg(n.querySelector("[data-q]"), s.quality, (v) => this.act.setting("quality", v));
    this.escape = close;
  }
  codex(progress, back) {
    const tier = progress ? wardenTier(progress) : this.tier;
    const n = el(`<div class="lg-card hi modal codex"><div class="head"><h2>图鉴</h2><div class="lg-seg" data-tab><span class="thumb"></span><button data-v="wardens">芽灵</button><button data-v="foes">锈潮</button><button data-v="reactions">元素反应</button><button data-v="relics">祝福</button></div><button class="lg-pill" data-close>返回</button></div><div class="list"></div></div>`);
    const list = n.querySelector(".list");
    const show = (tab) => {
      list.scrollTop = 0;
      if (tab === "wardens") list.innerHTML = WARDEN_KEYS.map((k) => { const d = WARDENS[k]; const e = ELEMENTS[d.element]; const lock = d.unlock > tier; return `<div class="entry ${lock ? "lock" : ""}"><img src="${this.portraits[k]}" alt=""><div><h4>${d.name}<span class="elem" style="--el:${hex(e.color)}">${e.name}</span></h4><p>${lock ? `到达${ISLES[d.unlock - 1].name}时解锁。` : d.desc}</p><p class="evo"><b>${d.evo[0].name}</b> ${d.evo[0].desc}</p><p class="evo"><b>${d.evo[1].name}</b> ${d.evo[1].desc}</p></div></div>`; }).join("");
      if (tab === "foes") list.innerHTML = Object.entries(FOES).map(([k, d]) => `<div class="entry"><img src="${this.portraits[k]}" alt=""><div><h4>${d.name}</h4><p>${d.desc}</p><p class="evo">生命 <b>${d.hp}</b>　速度 <b>${d.speed}</b>${d.armor ? `　护甲 <b>${d.armor}</b>` : ""}　闯入损失 <b>${d.toll}</b></p></div></div>`).join("");
      if (tab === "reactions") list.innerHTML = Object.values(REACTIONS).map((r) => `<div class="entry"><span class="glyph" style="color:${r.color}">${r.name[0]}</span><div><h4 style="color:${r.color}">${r.name}</h4><p><b style="color:var(--text)">${r.how}</b></p><p>${r.desc}</p></div></div>`).join("");
      if (tab === "relics") list.innerHTML = Object.values(RELICS).map((r) => `<div class="entry"><span class="glyph" style="color:var(--accent)">${r.icon}</span><div><h4>${r.name}</h4><p>${r.desc}</p></div></div>`).join("");
    };
    const close = back || (() => this.closeOverlay());
    n.querySelector("[data-close]").onclick = close;
    this.overlay(n, { dismiss: close });
    this.escape = close;
    this.seg(n.querySelector("[data-tab]"), "wardens", show);
    show("wardens");
  }
}
