import * as THREE from "three";
import "./styles.css";
import {
  plantTypes,
  zombieTypes,
  levels,
  difficulties,
  ranks,
  freshProgress,
  sanitizeProgress,
  rankInfo,
  awardVictory,
  waveCount,
  enemyForSpawn,
  upgradeCost,
  plantPower,
} from "./rules.js";
import { AudioEngine, loadSettings, saveSettings } from "./audio/engine.js";
import { buildRig, portrait, flatTexture } from "./art/rig.js";
import { plantRigs } from "./art/plants.js";
import { zombieRig, zombieStyles } from "./art/zombies.js";
import { sunRig, mowerRig, projectileRigs } from "./art/props.js";
import { Effects } from "./fx.js";
import { PostFX } from "./post.js";
import { levelThemes, menuMood } from "./themes.js";

const SAVE_KEY = "garden-defense-campaign-v1";
let progress;
let mapWasPaused = false;
let saveAvailable = true;
try {
  progress = sanitizeProgress(JSON.parse(localStorage.getItem(SAVE_KEY)));
} catch {
  progress = freshProgress();
}
try {
  localStorage.setItem(SAVE_KEY, JSON.stringify(progress));
} catch {
  saveAvailable = false;
}

const settings = loadSettings();
const audio = new AudioEngine(settings);

// Rig specs are built once; their painted parts are cached as textures.
const plantSpecs = Object.fromEntries(Object.keys(plantTypes).map((t) => [t, plantRigs[t]()]));
const zombieSpecs = Object.fromEntries(Object.keys(zombieTypes).map((t) => [t, zombieRig(t)]));
const propSpecs = {
  sun: sunRig(),
  mower: mowerRig(),
  pea: projectileRigs.pea(),
  snow: projectileRigs.snow(),
  melon: projectileRigs.melon(),
};
const portraits = Object.fromEntries(
  Object.keys(plantTypes).map((t) => [t, portrait("plant:" + t, plantSpecs[t], 160).toDataURL()]),
);
const zombiePortraits = Object.fromEntries(
  Object.keys(zombieTypes).map((t) => [t, portrait("zombie:" + t, zombieSpecs[t], 120, { fill: 0.98 }).toDataURL()]),
);

document.querySelector(".seed-tray").innerHTML = Object.entries(plantTypes)
  .map(
    ([type, def]) =>
      `<button class="seed-card" type="button" data-plant="${type}" title="${def.tip}"><span class="seed-art"><img src="${portraits[type]}" alt="" draggable="false" /></span><span class="seed-name">${def.name}<small>${def.tip}</small></span><b><i class="sun-dot"></i>${def.cost}</b><em></em><span class="seed-cd"></span></button>`,
  )
  .join("");
document.querySelector("#enemy-guide").innerHTML = Object.entries(zombieTypes)
  .map(
    ([type, def]) =>
      `<div class="enemy-entry"><img src="${zombiePortraits[type]}" alt="" /><div><strong>${def.name}</strong>${def.tip}</div></div>`,
  )
  .join("");
document.querySelector(".brand-icon").src = portrait("plant:sunflower", plantSpecs.sunflower, 96, { fill: 1 }).toDataURL();

const canvas = document.querySelector("#game");
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: false,
  powerPreference: "high-performance",
});
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x15220f);

const camera = new THREE.OrthographicCamera(-8, 8, 4.5, -4.5, 0.1, 100);
camera.position.set(0, 0, 10);
camera.lookAt(0, 0, 0);
const post = new PostFX(renderer, scene, camera);

const loader = new THREE.TextureLoader();
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

const ui = {
  sun: document.querySelector("#sun-count"),
  sunMeter: document.querySelector(".sun-meter"),
  wave: document.querySelector("#wave-count"),
  pauseButton: document.querySelector("#pause-button"),
  pauseIcon: document.querySelector("#pause-icon"),
  restartButton: document.querySelector("#restart-button"),
  message: document.querySelector("#message"),
  messageTitle: document.querySelector("#message-title"),
  messageCopy: document.querySelector("#message-copy"),
  messageStars: document.querySelector("#message-stars"),
  messageRestart: document.querySelector("#message-restart"),
  campaign: document.querySelector("#campaign"),
  battlefield: document.querySelector(".battlefield"),
  announce: document.querySelector("#announce"),
  settings: document.querySelector("#settings"),
  soundButton: document.querySelector("#sound-button"),
  seedCards: [...document.querySelectorAll(".seed-card")],
};

const board = {
  rows: 5,
  cols: 9,
  xMin: -4.82,
  xMax: 5.74,
  yMin: -3.1,
  yMax: 2.82,
  get cellW() {
    return (this.xMax - this.xMin) / this.cols;
  },
  get cellH() {
    return (this.yMax - this.yMin) / this.rows;
  },
};
const PLANT_FOOT = -0.47;
const ZOMBIE_FOOT = -0.55;

const state = {
  sun: 550,
  level: 1,
  mode: "plant",
  phase: "preparation",
  phaseTimer: 25,
  spawned: 0,
  totalKilled: 0,
  cardCooldowns: {},
  supportCooldown: 0,
  won: false,
  selected: "shooter",
  wave: 1,
  spawnTimer: 1.8,
  waveTimer: 0,
  backgroundSunTimer: 4.5,
  gameTime: 0,
  paused: false,
  ended: false,
  grid: Array.from({ length: board.rows }, () => Array(board.cols).fill(null)),
  plants: [],
  zombies: [],
  peas: [],
  suns: [],
  mowers: [],
  floatingTexts: [],
  drag: null,
};

const textures = {};
const cellMarkers = [];
const root = new THREE.Group();
scene.add(root);

const groups = {
  board: new THREE.Group(),
  ambient: new THREE.Group(),
  actors: new THREE.Group(),
  effects: new THREE.Group(),
  overlays: new THREE.Group(),
  fx: new THREE.Group(),
};
root.add(groups.board, groups.ambient, groups.actors, groups.effects, groups.overlays, groups.fx);
const fx = new Effects(groups.fx, camera);
fx.onFlash = () => {
  post.lightning(0.95);
  window.setTimeout(() => audio.play("thunder"), 250 + Math.random() * 900);
};
const view = { displaySun: 0, intensity: -1, hover: null, ghost: null, ghostType: null, lastCountdown: 0, time: 0 };

// Canvas-painted floating text should use the display font once it arrives.
document.fonts?.load('40px "ZCOOL KuaiLe"').catch(() => {});
await loadTextures();
buildBoard();
applyQuality();
resetGame();
showMap();
resize();
document.querySelector("#loading").classList.add("done");
window.setTimeout(() => document.querySelector("#loading").remove(), 600);
window.addEventListener("resize", resize);
canvas.addEventListener("pointerdown", onPointerDown);
canvas.addEventListener("pointermove", onCanvasHover);
canvas.addEventListener("pointerleave", () => updateHover(null));
window.addEventListener("pointermove", onPointerMove);
window.addEventListener("pointerup", onPointerUp);
window.addEventListener("pointercancel", cancelDrag);
// Browsers only allow audio after a user gesture.
const unlockAudio = () => {
  audio.unlock();
  refreshMusic();
};
window.addEventListener("pointerdown", unlockAudio, { capture: true });
window.addEventListener("keydown", unlockAudio, { capture: true });

ui.seedCards.forEach((card) => {
  card.addEventListener("pointerdown", onSeedPointerDown);
  card.addEventListener("click", () => {
    if (state.ended || state.paused || plantTypes[card.dataset.plant].unlock > progress.unlocked) return;
    if (state.selected !== card.dataset.plant || state.mode !== "plant") audio.play("select");
    state.mode = "plant";
    state.selected = card.dataset.plant;
    syncUi();
  });
});

ui.pauseButton.addEventListener("click", () => {
  if (state.ended) return;
  cancelDrag();
  state.paused = !state.paused;
  audio.play("click");
  refreshMusic();
  syncUi();
});
ui.restartButton.addEventListener("click", () => {
  audio.play("click");
  resetGame();
});
ui.messageRestart.addEventListener("click", () => {
  if (state.won && state.level < levels.length) state.level++;
  audio.play("click");
  resetGame();
});
document.querySelector("#map-button").addEventListener("click", () => {
  audio.play("click");
  showMap();
});
document.querySelector("#message-map").addEventListener("click", () => {
  audio.play("click");
  showMap();
});
document.querySelector("#map-close").addEventListener("click", () => {
  audio.play("click");
  closeMap();
});
document.querySelector("#difficulty").value = progress.difficulty;
document.querySelector("#difficulty").addEventListener("change", (event) => {
  progress.difficulty = event.target.value;
  saveProgress();
});
document.querySelectorAll("[data-mode]").forEach((button) =>
  button.addEventListener("click", () => {
    if (state.paused || state.ended) return;
    cancelDrag();
    state.mode = state.mode === button.dataset.mode ? "plant" : button.dataset.mode;
    audio.play("select");
    syncUi();
  }),
);
setupSettings();
window.addEventListener("keydown", (event) => {
  if (event.target.matches("button, select, input") || event.repeat) return;
  if (event.code === "Space") {
    event.preventDefault();
    ui.pauseButton.click();
  }
  if (event.key === "Escape") {
    cancelDrag();
    state.mode = "plant";
    syncUi();
  }
  if (event.key.toLowerCase() === "m") toggleMute();
  const slot = Number(event.key);
  if (slot >= 1 && slot <= 9) ui.seedCards[slot - 1]?.click();
});
document.addEventListener("visibilitychange", () => {
  audio.suspend(document.hidden);
  if (document.hidden && !state.ended) {
    cancelDrag();
    state.paused = true;
    refreshMusic();
    syncUi();
  }
});

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  view.time += dt;
  if (!state.paused && !state.ended) {
    update(dt);
  } else if (state.ended) {
    fx.update(dt);
    for (const plant of state.plants) animatePlant(plant, dt);
  }
  animateAmbient();
  tweenSunCounter(dt);
  post.update(dt);
  render();
});

async function loadTextures() {
  await new Promise((resolve, reject) => {
    loader.load(
      "assets/lawn-board.png",
      (texture) => {
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.minFilter = THREE.LinearMipmapLinearFilter;
        texture.magFilter = THREE.LinearFilter;
        texture.anisotropy = 4;
        textures.board = texture;
        resolve();
      },
      undefined,
      reject,
    );
  });
}

function buildBoard() {
  groups.board.clear();
  cellMarkers.length = 0;
  const boardMesh = plane(textures.board, 16, 9, false);
  boardMesh.position.set(0, 0, -2);
  groups.board.add(boardMesh);

  for (let row = 0; row < board.rows; row += 1) {
    for (let col = 0; col < board.cols; col += 1) {
      const marker = new THREE.Mesh(
        new THREE.PlaneGeometry(board.cellW - 0.04, board.cellH - 0.04),
        new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        }),
      );
      const pos = cellToWorld(row, col);
      marker.position.set(pos.x, pos.y, -1.8);
      marker.userData = { row, col, isCell: true };
      cellMarkers.push(marker);
      groups.overlays.add(marker);
    }
  }
  // Row warning chevrons at the right edge of the lawn.
  for (let row = 0; row < board.rows; row++) {
    const warn = new THREE.Mesh(
      new THREE.PlaneGeometry(0.5, board.cellH * 0.9),
      new THREE.MeshBasicMaterial({ map: flatTexture("soft"), color: 0xff5a3a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    warn.position.set(board.xMax + 0.2, cellToWorld(row, 0).y, -1.7);
    warn.userData.warnRow = row;
    groups.overlays.add(warn);
  }
}

function applyTheme() {
  const theme = levelThemes[state.level - 1];
  post.setMood(ui.campaign.classList.contains("hidden") ? theme.mood : menuMood);
  fx.setWeather(theme.weather, { left: -6.8, right: 7.4, bottom: -3.6, top: 3.6 });
  clearGroup(groups.ambient);
  if (theme.rays) {
    for (let i = 0; i < 4; i++) {
      const beam = new THREE.Mesh(
        new THREE.PlaneGeometry(1.3 + i * 0.3, 11),
        new THREE.MeshBasicMaterial({ map: flatTexture("beam"), color: 0xfff1c4, transparent: true, opacity: 0.06, depthWrite: false, blending: THREE.AdditiveBlending }),
      );
      beam.position.set(-6 + i * 2.6, 3.4, 2.8);
      beam.rotation.z = 0.55;
      beam.geometry.translate(0, -5.5, 0);
      beam.userData.phase = i * 1.7;
      beam.renderOrder = 14;
      groups.ambient.add(beam);
    }
  }
}

function animateAmbient() {
  for (const beam of groups.ambient.children)
    beam.material.opacity = 0.08 + 0.045 * Math.sin(view.time * 0.4 + beam.userData.phase);
  const level = levels[state.level - 1];
  const nextRow = level.rows[(state.spawned + state.wave - 1) % level.rows.length];
  const warning =
    !state.ended && state.spawned < waveCount(state.level, state.wave) && (state.phase === "combat" || state.phaseTimer < 6);
  for (const child of groups.overlays.children) {
    if (child.userData.warnRow == null) continue;
    child.material.opacity = warning && child.userData.warnRow === nextRow ? 0.25 + 0.2 * Math.sin(view.time * 6) : 0;
  }
}

function resetGame() {
  cancelDrag();
  state.difficulty = progress.difficulty;
  state.rank = rankInfo(progress);
  state.mode = "plant";
  state.phase = "preparation";
  state.phaseTimer = difficulties[state.difficulty].preparation;
  state.spawned = 0;
  state.totalKilled = 0;
  state.cardCooldowns = {};
  state.supportCooldown = 0;
  state.won = false;
  ui.campaign.classList.add("hidden");
  clearGroup(groups.actors);
  clearGroup(groups.effects);
  fx.clear();
  hideGhost();
  state.sun = levels[state.level - 1].sun + difficulties[state.difficulty].sun + state.rank.bonusSun;
  view.displaySun = state.sun;
  state.selected = "shooter";
  state.wave = 1;
  state.spawnTimer = 2.2;
  state.waveTimer = 0;
  state.backgroundSunTimer = 3.8;
  state.gameTime = 0;
  state.paused = false;
  state.ended = false;
  state.grid = Array.from({ length: board.rows }, () => Array(board.cols).fill(null));
  state.plants = [];
  state.zombies = [];
  state.peas = [];
  state.suns = [];
  state.mowers = [];
  state.floatingTexts = [];
  state.drag = null;
  clearCellHighlight();

  for (let row = 0; row < board.rows; row += 1) {
    const mower = makeMower(row);
    state.mowers.push(mower);
    groups.actors.add(mower.mesh);
  }

  ui.message.classList.add("hidden");
  applyTheme();
  view.lastCountdown = Math.ceil(state.phaseTimer);
  const theme = levelThemes[state.level - 1];
  announce(`第 ${state.level} 关 · ${levels[state.level - 1].name}`, `${theme.time} · ${levels[state.level - 1].subtitle}`, "level");
  audio.stinger("levelStart");
  window.setTimeout(refreshMusic, 900);
  syncUi();
}

function update(dt) {
  state.gameTime += dt;
  state.backgroundSunTimer -= dt;
  state.supportCooldown = Math.max(0, state.supportCooldown - dt);
  for (const type in state.cardCooldowns) state.cardCooldowns[type] = Math.max(0, state.cardCooldowns[type] - dt);
  if (state.phase === "preparation" || state.phase === "break") {
    state.phaseTimer -= dt;
    const count = Math.ceil(state.phaseTimer);
    if (count !== view.lastCountdown && count <= 3 && count >= 1) {
      audio.play("tick");
      announce(String(count), state.phase === "preparation" ? "僵尸即将进攻" : "下一波即将到来", "count");
    }
    view.lastCountdown = count;
    if (state.phaseTimer <= 0) {
      state.phase = "combat";
      state.spawnTimer = 0;
      onWaveStart();
    }
  } else if (state.spawned < waveCount(state.level, state.wave)) {
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      spawnZombie();
      state.spawned++;
      state.spawnTimer = levels[state.level - 1].interval;
    }
  }
  if (state.backgroundSunTimer <= 0) {
    dropSun(-3.7 + Math.random() * 8.3, 3.1, 1.0 - Math.random() * 3.5);
    state.backgroundSunTimer = 5.5;
  }

  updatePlants(dt);
  updatePeas(dt);
  updateZombies(dt);
  updateSuns(dt);
  updateMowers(dt);
  fx.update(dt);

  if (
    !state.ended &&
    state.phase === "combat" &&
    state.spawned >= waveCount(state.level, state.wave) &&
    state.zombies.length === 0
  ) {
    if (state.wave === levels[state.level - 1].waves) endGame(true);
    else {
      state.wave++;
      state.spawned = 0;
      state.phase = "break";
      state.phaseTimer = 12;
      state.sun += 75;
      view.lastCountdown = 12;
      floatingText("补给 +75", 0, 1, "#ffe071");
      announce("本波已击退", "整备 12 秒 · 补给 +75 阳光", "clear");
      audio.play("upgrade");
    }
  }
  updateIntensity();
  syncUi();
}

function onWaveStart() {
  const final = state.wave === levels[state.level - 1].waves;
  audio.play("go");
  window.setTimeout(() => audio.play("horn", { final }), 200);
  if (final) announce("最后一波！", "守住这一波就能赢下本关", "final");
  else if (state.wave === 1) announce("僵尸来袭！", "按行预告部署火力", "wave");
  else announce(`第 ${state.wave} 波`, `共 ${levels[state.level - 1].waves} 波`, "wave");
  fx.shake(0.25);
}

function updateIntensity() {
  const final = state.wave === levels[state.level - 1].waves;
  const giant = state.zombies.some((z) => z.type === "giant");
  const value =
    state.phase !== "combat" ? 0.08 : final || giant ? 1 : 0.42 + Math.min(0.28, state.zombies.length * 0.04);
  if (Math.abs(value - view.intensity) > 0.04) {
    view.intensity = value;
    audio.setIntensity(value);
  }
}

function updatePlants(dt) {
  for (const plant of [...state.plants]) {
    const def = plantTypes[plant.type];
    if (plant.type === "bomb") {
      plant.cooldown -= dt;
      if (plant.cooldown <= 0) {
        for (const zombie of [...state.zombies]) {
          if (Math.abs(zombie.row - plant.row) <= 1 && Math.abs(zombie.x - plant.x) <= board.cellW * 1.5)
            hurtZombie(zombie, def.damage, { cause: "burn" });
        }
        explosion(plant.x, plant.baseY - 0.1, 1);
        floatingText("轰！", plant.x, plant.baseY + 0.6, "#ffcc79", { height: 0.55 });
        removePlant(plant, true);
        continue;
      }
    } else if (def.damage) {
      plant.cooldown -= dt;
      const targets = state.zombies
        .filter((z) => z.row === plant.row && z.x > plant.x - 0.3 && z.hp > 0)
        .sort((a, b) => a.x - b.x);
      if (plant.cooldown <= 0) {
        if (plant.type === "spike") {
          const nearby = state.zombies.filter((z) => z.row === plant.row && Math.abs(z.x - plant.x) < 0.6);
          nearby.forEach((z) => hurtZombie(z, def.damage * plantPower(plant) * state.rank.damageMultiplier, { sound: false }));
          if (nearby.length) {
            plant.cooldown = def.cooldown;
            plant.anim.fire = 0;
            audio.play("spike", { x: plant.x });
            fx.emit("spark", { x: plant.x, y: plant.baseY - 0.32, count: 4, spreadX: 0.35, speed: [0.5, 1.4], angle: [0.3, 2.8], life: 0.25, size: [0.08, 0.14], color: [0xffffff, 0xd6e4ea], additive: true, gravity: 4 });
          }
        } else if (targets.length) {
          if (def.chain) {
            const first = targets[0];
            const victims = [
              first,
              ...state.zombies.filter(
                (z) => z !== first && Math.abs(z.row - first.row) <= 1 && Math.abs(z.x - first.x) < 2,
              ),
            ].slice(0, def.chain);
            let origin = { x: plant.x, y: plant.baseY + 0.55 };
            victims.forEach((z) => {
              fx.bolt(origin.x, origin.y, z.x, z.baseY + 0.25);
              origin = { x: z.x, y: z.baseY + 0.25 };
              hurtZombie(z, def.damage * plantPower(plant) * state.rank.damageMultiplier, { sound: false, flash: 0xc9a8ff });
            });
            fx.flash(plant.x, plant.baseY + 0.55, 0xb48cff, 1.1, 0.3);
            audio.play("zap", { x: plant.x });
          } else {
            for (let i = 0; i < (def.shots || 1); i++) shootPea(plant, i, targets[0]);
          }
          plant.anim.fire = 0;
          plant.cooldown = def.cooldown / (1 + (plant.level - 1) * 0.1);
        }
      }
    }
    if (plant.type === "sunflower") {
      plant.sunTimer -= dt;
      if (plant.sunTimer <= 0) {
        dropSun(plant.x + 0.1, plant.baseY + 0.45, plant.baseY - 0.1);
        plant.anim.fire = 0;
        fx.flash(plant.x, plant.baseY + 0.12, 0xffd34a, 1.2, 0.4);
        plant.sunTimer = def.sunInterval / (1 + (plant.level - 1) * 0.3);
      }
    }
    animatePlant(plant, dt);
    updateHealthBar(plant);
  }
}

// ---- animation ---------------------------------------------------------------

const white = new THREE.Color(1, 1, 1);
const tintColor = new THREE.Color();
const frostColor = new THREE.Color(0.62, 0.84, 1.3);
const fuseColor = new THREE.Color(1, 0.6, 0.5);

function applyTint(entity, dt, base = white) {
  entity.anim.hit = Math.max(0, entity.anim.hit - dt * 6);
  const h = entity.anim.hit;
  tintColor.copy(base);
  if (h > 0) tintColor.lerp(entity.anim.hitColor ?? white, h * 0.6).multiplyScalar(1 + h * 0.9);
  entity.rig.setColor(tintColor);
}

function spawnPop(entity, dt) {
  entity.anim.age += dt;
  const t = entity.anim.age;
  const base = entity.rig.root.userData.baseScale;
  if (t > 0.9) {
    entity.rig.root.scale.set(base, base, 1);
    return;
  }
  const y = t < 0.1 ? 0.35 + (t / 0.1) * 0.75 : 1 + Math.sin((t - 0.1) * 18) * Math.exp(-(t - 0.1) * 7) * 0.12;
  entity.rig.root.scale.set(base / Math.sqrt(y), base * y, 1);
}

function blink(entity, dt, node) {
  if (!node) return;
  entity.anim.blink -= dt;
  if (entity.anim.blink < -0.12) entity.anim.blink = 2 + Math.random() * 4;
  node.scale.y = entity.anim.blink < 0 ? 0.12 : 1;
}

function animatePlant(plant, dt) {
  const n = plant.rig.nodes;
  const a = plant.anim;
  const t = state.gameTime + a.phase;
  a.fire += dt;
  spawnPop(plant, dt);
  // Short recoil pulse after firing: 0 → 1 → 0 over 0.25 s.
  const kick = a.fire < 0.25 ? Math.sin((a.fire / 0.25) * Math.PI) : 0;
  switch (plant.type) {
    case "shooter":
    case "ice":
    case "repeater":
      n.stem.rotation.z = Math.sin(t * 2.1) * 0.05;
      n.head.rotation.z = Math.sin(t * 2.1 + 0.7) * 0.05 - kick * 0.05;
      n.head.scale.set(1 - kick * 0.16, 1 + kick * 0.1, 1);
      n.head.position.x = n.head.userData.rest.x - kick * 0.06;
      blink(plant, dt, n.eye);
      if (plant.type === "ice" && Math.random() < dt * 1.2)
        fx.emit("shard", { x: plant.x + 0.4, y: plant.baseY + 0.22, z: 1.5, vx: 0.15, vy: 0.05, speed: 0.1, life: 0.8, size: [0.05, 0.09], color: 0xe6fbff, alpha: 0.8, spin: [-2, 2] });
      break;
    case "sunflower": {
      const ready = Math.max(0, 1 - plant.sunTimer / 1.2);
      n.stem.rotation.z = Math.sin(t * 1.5) * 0.05;
      n.head.rotation.z = Math.sin(t * 1.5 + 0.8) * 0.12;
      n.petals.rotation.z = Math.sin(t * 0.9) * 0.08 + ready * Math.sin(t * 20) * 0.04;
      const glowPulse = a.fire < 0.5 ? 1 - a.fire / 0.5 : 0;
      plant.rig.meshes.glow.material.opacity = Math.max(ready * 0.55, glowPulse * 0.9);
      n.face.scale.setScalar(1 + glowPulse * 0.08);
      blink(plant, dt, n.eyes);
      break;
    }
    case "wallnut": {
      const variant = plant.hp > plant.maxHp * 0.66 ? 0 : plant.hp > plant.maxHp * 0.33 ? 1 : 2;
      if (variant !== a.variant) {
        a.variant = variant;
        plant.rig.setVariant("body", variant);
      }
      n.body.scale.set(1 + Math.sin(t * 2) * 0.012, 1 - Math.sin(t * 2) * 0.015, 1);
      n.body.rotation.z = a.hit * Math.sin(t * 40) * 0.08;
      const threat = state.zombies.some((z) => z.row === plant.row && z.x > plant.x);
      a.lookTimer -= dt;
      if (a.lookTimer < 0) {
        a.lookTimer = 1.2 + Math.random() * 2;
        a.look = threat ? 0.03 : (Math.random() - 0.5) * 0.05;
      }
      n.pupils.position.x += ((threat ? 0.03 : a.look) - n.pupils.position.x) * Math.min(1, dt * 8);
      blink(plant, dt, n.eyes);
      break;
    }
    case "bomb": {
      const p = Math.min(1, Math.max(0, 1 - plant.cooldown));
      const s = 1 + p * 0.32 + Math.sin(t * 46) * 0.035 * p;
      n.cherryL.scale.setScalar(s);
      n.cherryR.scale.setScalar(s * 1.02);
      n.cherryL.position.x = n.cherryL.userData.rest.x + Math.sin(t * 61) * 0.02 * p;
      n.cherryR.position.x = n.cherryR.userData.rest.x + Math.sin(t * 53 + 1) * 0.02 * p;
      plant.rig.meshes.glow.material.opacity = p * (0.6 + 0.4 * Math.sin(t * 30));
      a.hitColor = fuseColor;
      a.hit = Math.max(a.hit, p * 0.4 * (0.5 + 0.5 * Math.sin(t * 24)));
      break;
    }
    case "spike":
      n.spikes.scale.y = 1 + (a.fire < 0.2 ? Math.sin((a.fire / 0.2) * Math.PI) * 0.55 : 0);
      break;
    case "cannon": {
      const f = a.fire;
      let rot = Math.sin(t * 1.8) * 0.03;
      if (f < 0.1) rot = (f / 0.1) * 0.35;
      else if (f < 0.24) rot = 0.35 - ((f - 0.1) / 0.14) * 2.6;
      else if (f < 0.7) rot = -2.25 + ((f - 0.24) / 0.46) * 2.25;
      n.arm.rotation.z = rot;
      n.melon.visible = f > 0.9 || f < 0.18;
      n.melon.scale.setScalar(f > 0.9 && f < 1.1 ? 0.6 + ((f - 0.9) / 0.2) * 0.4 : 1);
      n.body.scale.set(1 + kick * 0.05, 1 - kick * 0.06, 1);
      break;
    }
    case "lightning":
      n.stem.rotation.z = Math.sin(t * 1.7) * 0.05;
      n.head.rotation.z = Math.sin(t * 1.7 + 0.5) * 0.08;
      n.petals.rotation.z = t * 0.35;
      n.orb.scale.setScalar(1 + kick * 0.3 + Math.sin(t * 5) * 0.03);
      plant.rig.meshes.glow.material.opacity = 0.35 + Math.sin(t * 3) * 0.12 + kick * 0.6;
      if (Math.random() < dt * 1.5)
        fx.emit("spark", { x: plant.x + (Math.random() - 0.5) * 0.3, y: plant.baseY + 0.55 + (Math.random() - 0.5) * 0.3, z: 1.5, speed: [0.2, 0.6], life: 0.3, size: [0.06, 0.1], color: [0xd8c2ff, 0xffffff], additive: true });
      break;
    default:
      break;
  }
  applyTint(plant, dt);
}

function animateZombie(z, dt, eating) {
  const n = z.rig.nodes;
  const style = zombieStyles[z.type];
  const slow = z.slowTimer > 0 ? 0.45 : 1;
  const t = state.gameTime + z.phase;
  spawnPop(z, dt);
  if (!eating) z.walk += dt * z.speed * slow * (style.sport ? 12 : 14);
  const p = z.walk;
  const s = Math.sin(p);
  let bob = 0;
  if (eating) {
    const rate = (style.giant ? 4 : 10) * slow;
    const bite = Math.sin(t * rate);
    n.legFront.rotation.z = 0.06;
    n.legBack.rotation.z = -0.1;
    n.torso.rotation.z = 0.14 + bite * 0.03;
    n.head.rotation.z = 0.1 + bite * 0.12;
    n.jaw.rotation.z = -Math.max(0, bite) * 0.5;
    if (style.giant) {
      const phase = 1 - z.eatTimer / 0.55;
      n.armFront.rotation.z = phase < 0.7 ? -0.55 * (phase / 0.7) : -0.55 + 2.0 * ((phase - 0.7) / 0.3);
      n.armBack.rotation.z = 0.2;
    } else {
      n.armFront.rotation.z = 0.32 + bite * 0.22;
      n.armBack.rotation.z = 0.26 - bite * 0.16;
    }
  } else {
    const amp = style.sport ? 0.62 : style.giant ? 0.24 : 0.34;
    n.legFront.rotation.z = s * amp;
    n.legBack.rotation.z = -s * amp;
    bob = Math.abs(Math.cos(p)) * (style.giant ? 0.035 : 0.025);
    n.torso.rotation.z = (style.sport ? 0.2 : style.giant ? 0.04 : 0.07) + Math.sin(p * 2) * 0.02;
    n.head.rotation.z = Math.sin(p + 0.8) * 0.06;
    n.jaw.rotation.z = -(0.04 + Math.max(0, Math.sin(t * 1.3)) * 0.14);
    if (style.sport) {
      n.armFront.rotation.z = -s * 0.85;
      n.armBack.rotation.z = s * 0.85;
    } else if (style.giant) {
      n.armFront.rotation.z = Math.sin(p) * 0.05;
      n.armBack.rotation.z = -0.1 + Math.sin(p) * 0.08;
    } else {
      n.armFront.rotation.z = 0.06 + Math.sin(p * 0.5 + 1) * 0.07;
      n.armBack.rotation.z = -0.02 + Math.sin(p * 0.5) * 0.06;
    }
  }
  z.rig.root.position.y = ZOMBIE_FOOT + bob;
  if (z.slowTimer > 0 && Math.random() < dt * 3)
    fx.emit("shard", { x: z.x + (Math.random() - 0.5) * 0.3, y: z.baseY + Math.random() * 0.6, z: 1.5, vy: 0.3, life: 0.6, size: [0.05, 0.08], color: 0xdff8ff, alpha: 0.8 });
  applyTint(z, dt, z.slowTimer > 0 ? frostColor : white);
}

// ---- projectiles ---------------------------------------------------------------

function updatePeas(dt) {
  for (const pea of [...state.peas]) {
    if (pea.lob) {
      updateLob(pea, dt);
      continue;
    }
    pea.x += pea.speed * dt;
    pea.mesh.position.x = pea.x;
    pea.rig.root.rotation.z -= dt * 8;
    if (pea.slow && Math.random() < dt * 14)
      fx.emit("soft", { x: pea.x - 0.08, y: pea.y, z: 1.4, vx: -0.4, speed: 0.1, life: 0.35, size: [0.08, 0.14], color: 0xa8ecff, alpha: 0.6, additive: true });

    const hit = state.zombies.find(
      (zombie) =>
        zombie.row === pea.row &&
        zombie.hp > 0 &&
        Math.abs(zombie.x - pea.x) < 0.36 &&
        Math.abs(zombie.mesh.position.y - pea.y) < 0.82,
    );

    if (hit) {
      if (pea.slow) hit.slowTimer = pea.slow;
      impact(pea, hit);
      hurtZombie(hit, pea.damage, { sound: pea.slow ? "iceHit" : true });
      removeEntity(state.peas, pea, groups.effects);
      continue;
    }

    if (pea.x > 7.2) removeEntity(state.peas, pea, groups.effects);
  }
}

function updateLob(pea, dt) {
  const lob = pea.lob;
  lob.t += dt;
  if (lob.target && state.zombies.includes(lob.target)) lob.tx = lob.target.x;
  const u = Math.min(1, lob.t / lob.duration);
  pea.x = lob.sx + (lob.tx - lob.sx) * u;
  pea.y = lob.sy + (lob.ty - lob.sy) * u + lob.height * 4 * u * (1 - u);
  pea.mesh.position.set(pea.x, pea.y, rowDepth(pea.row) + 0.3);
  pea.rig.root.rotation.z -= dt * 5;
  pea.shadow.position.set(0, lob.ty - 0.5 - pea.y, -0.01);
  pea.shadow.scale.setScalar(0.6 + u * 0.4);
  if (u < 1) return;
  for (const zombie of [...state.zombies]) {
    if (Math.abs(zombie.row - pea.row) <= 1 && Math.abs(zombie.x - pea.x) < pea.splash)
      hurtZombie(zombie, pea.damage, { sound: false });
  }
  impact(pea, null);
  audio.play("melonHit", { x: pea.x });
  fx.shake(0.12);
  removeEntity(state.peas, pea, groups.effects);
}

function impact(pea, zombie) {
  const x = pea.x;
  const y = pea.y;
  if (pea.kind === "melon") {
    fx.emit("chunk", { x, y, count: 14, speed: [1.2, 3], angle: [0.2, Math.PI - 0.2], life: [0.5, 0.8], size: [0.08, 0.16], color: [0xe8473f, 0xff7b6b, 0x3f9a36, 0x2a6e24], gravity: 7, spin: [-8, 8], floor: y - 0.4 });
    fx.emit("smoke", { x, y: y - 0.1, count: 5, speed: [0.3, 0.8], angle: [0, Math.PI], life: [0.5, 0.8], size: [0.35, 0.55], grow: 1.6, color: 0xd9e8c2, alpha: 0.5 });
    fx.shockwave(x, y - 0.25, 0xffd2a0, 2.4, 0.4);
    return;
  }
  const snow = pea.kind === "snow";
  fx.emit(snow ? "shard" : "chunk", {
    x: x + 0.05,
    y,
    count: snow ? 8 : 7,
    speed: [0.8, 2.2],
    angle: [Math.PI * 0.45, Math.PI * 1.55],
    life: [0.3, 0.5],
    size: [0.05, 0.1],
    color: snow ? [0xe8fbff, 0x9fe6ff] : [0x9be35a, 0x6fbf2f, 0xc9f58a],
    gravity: 5,
    spin: [-10, 10],
  });
  fx.flash(x + 0.05, y, snow ? 0x9fe6ff : 0xc9f58a, 0.45, 0.14);
  if (zombie?.slowTimer > 0 && snow) fx.emit("soft", { x, y, count: 4, speed: [0.3, 0.8], life: 0.5, size: [0.15, 0.25], color: 0xdff8ff, alpha: 0.6, additive: true });
}

// ---- zombies ---------------------------------------------------------------

function updateZombies(dt) {
  for (const zombie of [...state.zombies]) {
    if (!state.zombies.includes(zombie)) continue;
    zombie.slowTimer = Math.max(0, zombie.slowTimer - dt);
    if (zombie.type === "healer") {
      zombie.healTimer -= dt;
      if (zombie.healTimer <= 0) {
        let healed = false;
        for (const friend of state.zombies) {
          if (Math.abs(friend.row - zombie.row) <= 1 && Math.abs(friend.x - zombie.x) < 1.8) {
            friend.hp = Math.min(friend.maxHp, friend.hp + 25);
            healed = true;
            fx.emit("heal", { x: friend.x, y: friend.baseY + 0.2, count: 3, spreadX: 0.2, vy: 0.7, speed: 0.1, life: 0.9, size: [0.1, 0.16], rot: 0, color: 0x6dffa8, additive: true, fadeAt: 0.4 });
          }
        }
        if (healed) {
          fx.shockwave(zombie.x, zombie.baseY - 0.35, 0x6dffa8, 3.4, 0.6);
          audio.play("heal", { x: zombie.x });
        }
        zombie.healTimer = 4;
      }
    }
    zombie.groanTimer -= dt;
    if (zombie.groanTimer <= 0) {
      zombie.groanTimer = 5 + Math.random() * 9;
      audio.play("groan", { x: zombie.x, pitch: zombie.type === "giant" ? 62 : zombie.type === "runner" ? 150 : undefined });
    }
    updateHealthBar(zombie);
    const blocker = state.plants.find(
      (plant) =>
        plant.type !== "spike" && plant.row === zombie.row && Math.abs(plant.x - zombie.x) < 0.44 && plant.hp > 0,
    );

    if (blocker) {
      zombie.eatTimer -= dt;
      zombie.mesh.position.x = zombie.x;
      if (zombie.eatTimer <= 0) {
        blocker.hp -= zombie.damage;
        zombie.eatTimer = 0.55;
        blocker.anim.hit = 0.7;
        if (zombie.type === "giant") {
          audio.play("slam", { x: zombie.x });
          fx.shake(0.35);
          fx.emit("smoke", { x: blocker.x, y: blocker.baseY - 0.35, count: 6, speed: [0.5, 1.2], angle: [0, Math.PI], life: 0.7, size: [0.3, 0.5], grow: 1.5, color: 0xcbb592, alpha: 0.55 });
        } else audio.play("chomp", { x: zombie.x });
        fx.emit("leaf", { x: blocker.x + 0.1, y: blocker.baseY + 0.1, count: 2, speed: [0.5, 1.2], angle: [0.5, 2.6], life: 0.6, size: [0.07, 0.11], color: [0x6cbf3a, 0x4f9a25], gravity: 4, spin: [-6, 6] });
        if (blocker.hp <= 0) {
          audio.play("gulp", { x: blocker.x });
          removePlant(blocker);
        }
      }
      animateZombie(zombie, dt, true);
    } else {
      zombie.x -= zombie.speed * dt * (zombie.slowTimer > 0 ? 0.45 : 1);
      zombie.mesh.position.x = zombie.x;
      zombie.mesh.position.y = zombie.baseY;
      animateZombie(zombie, dt, false);
    }

    if (zombie.x < -5.55) {
      const mower = state.mowers.find((item) => item.row === zombie.row && !item.used);
      if (mower) {
        mower.active = true;
        mower.used = true;
        audio.play("mower", { x: mower.x });
        fx.emit("smoke", { x: mower.x - 0.2, y: mower.mesh.position.y + 0.3, count: 6, speed: [0.3, 0.7], life: 0.8, size: [0.25, 0.4], grow: 1.8, color: 0x9a9a9a, alpha: 0.6 });
      } else if (
        !state.mowers.some((item) => item.row === zombie.row && item.active && item.x < zombie.x + 0.8)
      ) {
        endGame(false);
        return;
      }
    }
  }
}

function updateSuns(dt) {
  for (const sun of [...state.suns]) {
    const n = sun.rig.nodes;
    n.rays.rotation.z += dt * (sun.collecting ? 6 : 0.9);
    if (sun.collecting) {
      const target = getSunMeterWorldPosition();
      sun.targetX = target.x;
      sun.targetY = target.y;
      sun.x += (sun.targetX - sun.x) * Math.min(1, dt * 8.5);
      sun.y += (sun.targetY - sun.y) * Math.min(1, dt * 8.5);
      sun.mesh.position.set(sun.x, sun.y, 2.2);
      sun.mesh.scale.setScalar(Math.max(0.35, sun.mesh.scale.x - dt * 1.35));
      if (Math.random() < dt * 30)
        fx.emit("spark", { x: sun.x, y: sun.y, z: 2.1, speed: [0.1, 0.4], life: 0.35, size: [0.08, 0.14], color: [0xffe46a, 0xffffff], additive: true });

      if (Math.hypot(sun.targetX - sun.x, sun.targetY - sun.y) < 0.08) {
        state.sun += 25;
        pulseSunMeter();
        removeEntity(state.suns, sun, groups.effects);
        syncUi();
      }
      continue;
    }

    if (sun.y > sun.targetY) {
      sun.y -= dt * 0.65;
      sun.mesh.position.y = Math.max(sun.targetY, sun.y);
      if (sun.y <= sun.targetY) fx.emit("spark", { x: sun.x, y: sun.targetY - 0.1, count: 4, speed: [0.3, 0.8], angle: [0.2, 2.9], life: 0.3, size: [0.08, 0.12], color: 0xfff0a0, additive: true });
    }
    sun.life -= dt;
    n.core.scale.setScalar(1 + Math.sin(state.gameTime * 4 + sun.x) * 0.05);
    sun.rig.meshes.glow.material.opacity = 0.55 + Math.sin(state.gameTime * 3 + sun.x) * 0.2;
    sun.mesh.scale.setScalar(Math.min(1, sun.mesh.scale.x + dt * 4));
    if (sun.life <= 4) collectSun(sun);
  }
}

function updateMowers(dt) {
  for (const mower of state.mowers) {
    if (!mower.active) continue;
    mower.x += dt * 5.4;
    mower.mesh.position.x = mower.x;
    mower.rig.root.rotation.z = Math.sin(state.gameTime * 28) * 0.04;
    mower.rig.nodes.wheelA.rotation.z -= dt * 30;
    mower.rig.nodes.wheelB.rotation.z -= dt * 30;
    if (Math.random() < dt * 30) {
      fx.emit("leaf", { x: mower.x + 0.3, y: mower.mesh.position.y + 0.05, z: 1.5, speed: [0.6, 1.6], angle: [0.6, 2.6], life: 0.5, size: [0.06, 0.1], color: [0x7fc24a, 0x5ea431, 0xa6d86b], gravity: 6, spin: [-10, 10] });
      fx.emit("smoke", { x: mower.x - 0.25, y: mower.mesh.position.y + 0.4, z: 1.5, vx: -0.4, vy: 0.4, life: 0.6, size: [0.18, 0.3], grow: 1.8, color: 0x8a8a8a, alpha: 0.4 });
    }

    for (const zombie of [...state.zombies]) {
      if (zombie.row === mower.row && Math.abs(zombie.x - mower.x) < 0.72) {
        fx.shake(0.15);
        killZombie(zombie, "mower");
      }
    }

    if (mower.x > 7.1) {
      mower.active = false;
      groups.actors.remove(mower.mesh);
      disposeMesh(mower.mesh);
    }
  }
}

// ---- input ---------------------------------------------------------------

function onPointerDown(event) {
  if (state.paused || state.ended) return;
  const hit = pickAt(event.clientX, event.clientY);
  const sun = hit.find((item) => item.object.userData.sun)?.object.userData.sun;
  if (sun) {
    collectSun(sun);
    return;
  }

  const cell = hit.find((item) => item.object.userData.isCell)?.object.userData;
  if (!cell) return;
  if (state.mode === "plant") plantAt(cell.row, cell.col);
  else useTool(cell.row, cell.col);
  updateHover(null);
}

function onCanvasHover(event) {
  if (state.drag || event.pointerType === "touch") return;
  updateHover(pickCellAt(event.clientX, event.clientY));
}

function updateHover(cell) {
  view.hover = cell;
  if (state.drag) return;
  if (!cell || state.paused || state.ended) {
    hideGhost();
    clearCellHighlight();
    return;
  }
  if (state.mode === "plant") {
    const valid = canPlantAt(cell.row, cell.col, state.selected);
    highlightCell(cell, valid);
    if (valid) showGhost(cell, state.selected);
    else hideGhost();
  } else {
    hideGhost();
    const plant = state.grid[cell.row][cell.col];
    if (state.mode === "support") highlightRow(cell.row, state.supportCooldown <= 0 && state.sun >= 50);
    else highlightCell(cell, Boolean(plant && (state.mode === "shovel" || (plant.type !== "bomb" && plant.level < 3))), state.mode === "shovel" ? 0xff8a6a : 0x9fe8ff);
  }
}

function showGhost(cell, type) {
  if (view.ghostType !== type) {
    hideGhost();
    const actor = makeActor("plant:" + type, plantSpecs[type], PLANT_FOOT, 0.7);
    actor.rig.setOpacity(0.5);
    view.ghost = actor;
    view.ghostType = type;
    groups.overlays.add(actor.mesh);
  }
  const pos = cellToWorld(cell.row, cell.col);
  view.ghost.mesh.position.set(pos.x, pos.y + 0.05 + (type === "spike" ? 0.12 : 0), rowDepth(cell.row) - 0.01);
  view.ghost.mesh.visible = true;
}

function hideGhost() {
  if (!view.ghost) return;
  groups.overlays.remove(view.ghost.mesh);
  disposeMesh(view.ghost.mesh);
  view.ghost = null;
  view.ghostType = null;
}

function onSeedPointerDown(event) {
  if (state.paused || state.ended || event.button !== 0) return;
  const card = event.currentTarget;
  const type = card.dataset.plant;
  if (plantTypes[type].unlock > progress.unlocked) return;
  cancelDrag();
  state.mode = "plant";
  state.selected = type;
  syncUi();
  // Touch users tap to select, leaving horizontal card scrolling available.
  if (event.pointerType === "touch") return;

  const ghost = document.createElement("div");
  ghost.className = "drag-ghost";
  ghost.innerHTML = `<img src="${portraits[type]}" alt="" />`;
  document.body.append(ghost);

  state.drag = {
    type,
    pointerId: event.pointerId,
    ghost,
    sourceCard: card,
    currentCell: null,
  };
  card.classList.add("dragging");
  card.setPointerCapture?.(event.pointerId);
  updateDrag(event.clientX, event.clientY);
  event.preventDefault();
}

function onPointerMove(event) {
  if (!state.drag || event.pointerId !== state.drag.pointerId) return;
  updateDrag(event.clientX, event.clientY);
}

function onPointerUp(event) {
  if (!state.drag || event.pointerId !== state.drag.pointerId) return;
  const drag = state.drag;
  updateDrag(event.clientX, event.clientY);
  if (drag.currentCell) {
    plantAt(drag.currentCell.row, drag.currentCell.col, drag.type);
  }
  cancelDrag();
}

function updateDrag(clientX, clientY) {
  const drag = state.drag;
  if (!drag) return;
  drag.ghost.style.left = `${clientX}px`;
  drag.ghost.style.top = `${clientY}px`;

  const cell = pickCellAt(clientX, clientY);
  drag.currentCell = cell;
  const valid = cell && canPlantAt(cell.row, cell.col, drag.type);
  drag.ghost.classList.toggle("invalid", !valid);
  drag.ghost.classList.toggle("over-lawn", Boolean(cell));
  highlightCell(cell, valid);
  if (valid) showGhost(cell, drag.type);
  else hideGhost();
}

function cancelDrag() {
  if (!state.drag) return;
  state.drag.sourceCard.classList.remove("dragging");
  state.drag.ghost.remove();
  state.drag = null;
  clearCellHighlight();
  hideGhost();
}

function pickAt(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -(((clientY - rect.top) / rect.height) * 2 - 1);
  raycaster.setFromCamera(pointer, camera);
  return raycaster.intersectObjects([...groups.effects.children, ...groups.overlays.children.filter((o) => o.userData.isCell)], true);
}

function pickCellAt(clientX, clientY) {
  const topElement = document.elementFromPoint(clientX, clientY);
  if (topElement?.closest(".seed-tray, .topbar, .message")) {
    return null;
  }
  const hit = pickAt(clientX, clientY);
  return hit.find((item) => item.object.userData.isCell)?.object.userData ?? null;
}

function canPlantAt(row, col, type) {
  const definition = plantTypes[type];
  return Boolean(
    !state.paused &&
    !state.ended &&
    definition &&
    definition.unlock <= progress.unlocked &&
    !state.grid[row][col] &&
    state.sun >= definition.cost &&
    !(state.cardCooldowns[type] > 0),
  );
}

function highlightCell(cell, valid, hex) {
  clearCellHighlight();
  if (!cell) return;
  const marker = cellMarkers.find((item) => item.userData.row === cell.row && item.userData.col === cell.col);
  if (!marker) return;
  marker.material.opacity = 0.28;
  marker.material.color.set(valid ? hex ?? 0xfff1a0 : 0xff6558);
}

function highlightRow(row, valid) {
  clearCellHighlight();
  for (const marker of cellMarkers)
    if (marker.userData.row === row) {
      marker.material.opacity = 0.2;
      marker.material.color.set(valid ? 0xffb35a : 0xff6558);
    }
}

function clearCellHighlight() {
  for (const marker of cellMarkers) marker.material.opacity = 0;
}

// ---- entities ---------------------------------------------------------------

function makeShadow(width, y) {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, width * 0.3),
    new THREE.MeshBasicMaterial({ map: flatTexture("shadow"), transparent: true, depthWrite: false }),
  );
  mesh.position.set(0, y, -0.01);
  mesh.renderOrder = -1;
  return mesh;
}

function makeActor(id, spec, footY, shadowWidth) {
  const rig = buildRig(id, spec);
  const mesh = new THREE.Group();
  rig.root.position.y = footY;
  const shadow = shadowWidth > 0 ? makeShadow(shadowWidth, footY + 0.01) : null;
  if (shadow) mesh.add(shadow);
  mesh.add(rig.root);
  return { rig, mesh, shadow };
}

const newAnim = () => ({ fire: 9, hit: 0, age: 0, blink: 1 + Math.random() * 4, phase: Math.random() * 10, lookTimer: 0, look: 0, variant: 0 });

function plantAt(row, col, type = state.selected) {
  const definition = plantTypes[type];
  if (state.paused || state.ended || !definition || definition.unlock > progress.unlocked) return;
  const pos = cellToWorld(row, col);
  if (state.grid[row][col]) {
    floatingText("已有植物", pos.x, pos.y, "#ffe071");
    audio.play("invalid");
    return;
  }
  if (state.cardCooldowns[type] > 0) {
    floatingText("卡牌冷却中", pos.x, pos.y, "#ffe071");
    audio.play("invalid");
    return;
  }
  if (state.sun < definition.cost) {
    floatingText("阳光不足", pos.x, pos.y + 0.45, "#ffef9a");
    audio.play("invalid");
    flashSunMeter();
    return;
  }

  state.sun -= definition.cost;
  state.cardCooldowns[type] = definition.recharge || 0;
  const foot = type === "spike" ? PLANT_FOOT + 0.12 : PLANT_FOOT;
  const { rig, mesh } = makeActor("plant:" + type, plantSpecs[type], foot, type === "spike" ? 1.0 : 0.78);
  mesh.position.set(pos.x, pos.y + 0.05, rowDepth(row));
  mesh.userData.plant = true;
  const plant = {
    type,
    row,
    col,
    x: pos.x,
    baseY: pos.y + 0.05,
    hp: definition.hp,
    maxHp: definition.hp,
    level: 1,
    invested: definition.cost,
    cooldown: type === "bomb" ? 1 : 0.55,
    sunTimer: 4.5 + Math.random() * 2.5,
    mesh,
    rig,
    anim: newAnim(),
  };
  addHealthBar(plant, type === "spike" ? 0.0 : 0.62);
  state.grid[row][col] = plant;
  state.plants.push(plant);
  groups.actors.add(mesh);
  audio.play("plant", { x: pos.x });
  if (type === "bomb") audio.play("fuse", { x: pos.x });
  fx.emit("chunk", { x: pos.x, y: pos.y - 0.38, count: 8, spreadX: 0.25, speed: [0.6, 1.5], angle: [0.4, Math.PI - 0.4], life: [0.35, 0.55], size: [0.05, 0.09], color: [0x6b4a2a, 0x8a6236, 0x4d331b], gravity: 6, spin: [-8, 8], floor: pos.y - 0.45 });
  fx.emit("smoke", { x: pos.x, y: pos.y - 0.36, count: 4, spreadX: 0.25, speed: [0.1, 0.35], angle: [0, Math.PI], life: 0.6, size: [0.25, 0.4], grow: 1.6, color: 0xd8caa6, alpha: 0.45 });
  syncUi();
}

function spawnZombie() {
  const level = levels[state.level - 1];
  const row = level.rows[(state.spawned + state.wave - 1) % level.rows.length];
  const type = enemyForSpawn(state.level, state.wave, state.spawned);
  const def = zombieTypes[type];
  const difficulty = difficulties[state.difficulty];
  const pos = cellToWorld(row, board.cols - 1);
  const giant = type === "giant";
  const { rig, mesh } = makeActor("zombie:" + type, zombieSpecs[type], ZOMBIE_FOOT, giant ? 1.0 : 0.66);
  const x = 6.5;
  mesh.position.set(x, pos.y + 0.12, rowDepth(row) + 0.04);
  const hp = def.hp * difficulty.hp;
  const baseHp = zombieTypes.basic.hp * difficulty.hp;
  const zombie = {
    type,
    row,
    x,
    baseY: pos.y + 0.12,
    hp,
    maxHp: hp,
    armorHp: type === "cone" || type === "bucket" ? hp - baseHp : 0,
    speed: def.speed * difficulty.speed,
    damage: def.damage,
    eatTimer: 0.5,
    slowTimer: 0,
    healTimer: 4,
    groanTimer: 1 + Math.random() * 6,
    walk: Math.random() * 6,
    mesh,
    rig,
    anim: { ...newAnim(), age: 0.9 },
  };
  addHealthBar(zombie, giant ? 1.65 : 1.15);
  state.zombies.push(zombie);
  groups.actors.add(mesh);
  if (giant) {
    floatingText("巨人来袭！", 4.5, 2.8, "#ecb6ff", { height: 0.5 });
    announce("巨人来袭！", "集中火力，用寒冰与重炮应对", "final");
    audio.play("slam", { x });
    fx.shake(0.5);
  }
}

function shootPea(plant, shot = 0, target) {
  const def = plantTypes[plant.type];
  const kind = plant.type === "ice" ? "snow" : plant.type === "cannon" ? "melon" : "pea";
  const { rig, mesh, shadow } = makeActor("prop:" + kind, propSpecs[kind], 0, kind === "melon" ? 0.32 : 0.2);
  shadow.position.y = -0.62;
  shadow.material.opacity = 0.6;
  const pea = {
    row: plant.row,
    x: plant.x + 0.44 - shot * 0.26,
    y: plant.baseY + 0.18 + shot * 0.09,
    speed: 4,
    damage: def.damage * plantPower(plant) * state.rank.damageMultiplier,
    slow: def.slow,
    splash: def.splash,
    kind,
    mesh,
    rig,
    shadow,
  };
  if (kind === "melon") {
    const sx = plant.x - 0.3;
    const sy = plant.baseY + 0.55;
    const tx = target?.x ?? plant.x + 3;
    pea.x = sx;
    pea.y = sy;
    pea.lob = { sx, sy, tx, ty: plant.baseY + 0.05, target, t: 0, duration: 0.75 + Math.abs(tx - sx) * 0.06, height: 1.3 };
    audio.play("lob", { x: plant.x });
  } else {
    audio.play(kind === "snow" ? "snowShoot" : "shoot", { x: plant.x });
    fx.emit("soft", { x: pea.x + 0.02, y: pea.y, z: 1.4, count: 3, speed: [0.2, 0.6], angle: [-0.6, 0.6], life: 0.2, size: [0.12, 0.2], color: kind === "snow" ? 0xbff2ff : 0xd8ff9a, alpha: 0.7, additive: true });
  }
  mesh.position.set(pea.x, pea.y, rowDepth(plant.row) + 0.14);
  groups.effects.add(mesh);
  state.peas.push(pea);
}

function dropSun(x, y, targetY) {
  const { rig, mesh } = makeActor("prop:sun", propSpecs.sun, 0, 0);
  mesh.position.set(x, y, 1.2);
  mesh.scale.setScalar(0.3);
  mesh.renderOrder = 4;
  const sun = { x, y, targetY, life: 8.5, collecting: false, mesh, rig };
  for (const name of ["rays", "core"]) rig.meshes[name].userData.sun = sun;
  groups.effects.add(mesh);
  state.suns.push(sun);
  audio.play("sunSpawn", { x });
}

function collectSun(sun) {
  if (sun.collecting) return;
  sun.collecting = true;
  sun.life = 1.2;
  sun.mesh.traverse((child) => {
    child.userData.sun = null;
  });
  const target = getSunMeterWorldPosition();
  sun.targetX = target.x;
  sun.targetY = target.y;
  sun.mesh.position.z = 2.2;
  audio.play("sun", { x: sun.x });
  fx.emit("star", { x: sun.x, y: sun.y, z: 2.3, count: 6, speed: [0.8, 1.6], life: 0.45, size: [0.12, 0.2], color: [0xfff3a0, 0xffd34a], additive: true, drag: 3, spin: [-4, 4] });
}

function makeMower(row) {
  const pos = cellToWorld(row, 0);
  const { rig, mesh } = makeActor("prop:mower", propSpecs.mower, 0, 0);
  mesh.position.set(board.xMin - 0.56, pos.y - 0.36, rowDepth(row) + 0.06);
  return { row, x: mesh.position.x, active: false, used: false, mesh, rig };
}

function killZombie(zombie, cause = "hit") {
  if (!state.zombies.includes(zombie)) return;
  state.totalKilled++;
  const reward = zombieTypes[zombie.type].reward;
  state.sun += reward;
  state.zombies.splice(state.zombies.indexOf(zombie), 1);
  zombie.healthBar.parent.visible = false;
  const burnt = cause === "burn";
  const ground = zombie.baseY + ZOMBIE_FOOT;
  if (burnt) {
    fx.emit("smoke", { x: zombie.x, y: zombie.baseY + 0.2, count: 6, spreadX: 0.2, spreadY: 0.4, vy: 0.5, speed: 0.2, life: [0.8, 1.2], size: [0.3, 0.5], grow: 1.8, color: 0x3a3532, alpha: 0.6 });
  } else {
    detach(zombie, "head", { vx: 0.6 + Math.random() * 0.6, vy: 2.2, spin: -6 + Math.random() * 3, floor: ground + 0.08 });
    fx.emit("chunk", { x: zombie.x, y: zombie.baseY + 0.3, count: 6, speed: [0.6, 1.5], angle: [0.3, 2.8], life: 0.6, size: [0.05, 0.09], color: [0x9fbb8c, 0x6f8a5f], gravity: 6, spin: [-8, 8], floor: ground });
  }
  fx.corpse(zombie.mesh, zombie.rig, burnt ? "burn" : "fall");
  audio.play("die", { x: zombie.x });
  fx.text("+" + reward, zombie.x, zombie.baseY + 0.8, "#ffe071", { height: 0.24, life: 0.8, rise: 0.35 });
}

function detach(zombie, name, motion) {
  const node = zombie.rig.nodes[name];
  if (!node?.parent) return;
  fx.debris(node, motion);
  zombie.rig.nodes[name] = new THREE.Group();
}

function updateZombieWear(zombie) {
  if (zombie.armorHp > 0 && !zombie.armorLost) {
    const left = (zombie.hp - (zombie.maxHp - zombie.armorHp)) / zombie.armorHp;
    if (left <= 0) {
      zombie.armorLost = true;
      audio.play("armorOff", { x: zombie.x });
      detach(zombie, "hat", { vx: 0.8, vy: 1.8, spin: -5, floor: zombie.baseY + ZOMBIE_FOOT + 0.06 });
    } else zombie.rig.setVariant("hat", left < 0.34 ? 2 : left < 0.67 ? 1 : 0);
  }
  const body = zombie.maxHp - zombie.armorHp;
  if (!zombie.armLost && zombie.type !== "giant" && zombie.hp < body * 0.5) {
    zombie.armLost = true;
    audio.play("limb", { x: zombie.x });
    detach(zombie, "armFront", { vx: -0.3, vy: 0.8, spin: 4, floor: zombie.baseY + ZOMBIE_FOOT + 0.04 });
  }
}

function hurtZombie(zombie, damage, opts = {}) {
  if (!state.zombies.includes(zombie)) return;
  const armored = zombie.armorHp > 0 && !zombie.armorLost;
  zombie.hp -= damage;
  zombie.anim.hit = 1;
  zombie.anim.hitColor = opts.flash ? new THREE.Color(opts.flash) : null;
  if (opts.sound !== false) {
    const sound = armored ? (zombie.type === "bucket" ? "metal" : "cone") : typeof opts.sound === "string" ? opts.sound : "hit";
    audio.play(sound, { x: zombie.x });
  }
  if (zombie.hp <= 0) killZombie(zombie, opts.cause);
  else {
    updateZombieWear(zombie);
    updateHealthBar(zombie);
  }
}

function removePlant(plant, silent = false) {
  state.grid[plant.row][plant.col] = null;
  removeEntity(state.plants, plant, groups.actors);
  if (!silent)
    fx.emit("leaf", { x: plant.x, y: plant.baseY, count: 8, speed: [0.6, 1.6], angle: [0.3, 2.8], life: [0.5, 0.8], size: [0.08, 0.13], color: [0x6cbf3a, 0x4f9a25, 0x8fd65a], gravity: 4, spin: [-8, 8], floor: plant.baseY - 0.45 });
}

function removeEntity(list, entity, parent) {
  const index = list.indexOf(entity);
  if (index !== -1) list.splice(index, 1);
  parent.remove(entity.mesh);
  disposeMesh(entity.mesh);
}

function explosion(x, y, scale = 1) {
  audio.play("explode", { x });
  fx.shake(0.55 * scale);
  fx.flash(x, y, 0xffd28a, 3.2 * scale, 0.4);
  fx.shockwave(x, y - 0.2, 0xffa860, 3.6 * scale, 0.5);
  fx.emit("soft", { x, y, count: 26, speed: [1.2, 3.6], life: [0.35, 0.7], size: [0.3, 0.6], grow: 0.4, color: [0xffe27a, 0xff9a3a, 0xff5a2a], additive: true, drag: 3.5 });
  fx.emit("smoke", { x, y, count: 12, spreadX: 0.4, speed: [0.5, 1.6], life: [0.9, 1.5], size: [0.5, 0.9], grow: 1.8, color: [0x4a4038, 0x6b5f55], alpha: 0.7, drag: 2, vy: 0.4 });
  fx.emit("chunk", { x, y, count: 14, speed: [2, 4.5], angle: [0.2, Math.PI - 0.2], life: [0.6, 1], size: [0.05, 0.1], color: [0x5b3a1e, 0x3d2914, 0xff8a3a], gravity: 8, spin: [-12, 12], floor: y - 0.4 });
  fx.emit("spark", { x, y, count: 12, speed: [2, 5], life: [0.2, 0.45], size: [0.12, 0.22], color: [0xffffff, 0xffd27a], additive: true, drag: 4 });
}

function floatingText(text, x, y, color, opts) {
  fx.text(text, x, y, color, opts);
}

function pulseSunMeter() {
  ui.sunMeter.classList.remove("collecting");
  void ui.sunMeter.offsetWidth;
  ui.sunMeter.classList.add("collecting");
}

function flashSunMeter() {
  ui.sunMeter.classList.remove("short");
  void ui.sunMeter.offsetWidth;
  ui.sunMeter.classList.add("short");
}

function tweenSunCounter(dt) {
  const diff = state.sun - view.displaySun;
  view.displaySun = Math.abs(diff) < 0.6 ? state.sun : view.displaySun + diff * Math.min(1, dt * 12);
  const shown = String(Math.round(view.displaySun));
  if (ui.sun.textContent !== shown) ui.sun.textContent = shown;
}

function announce(title, subtitle = "", tone = "wave") {
  const el = ui.announce;
  el.className = "announce";
  void el.offsetWidth;
  el.querySelector("strong").textContent = title;
  el.querySelector("small").textContent = subtitle;
  el.className = "announce show tone-" + tone;
}

function endGame(won) {
  if (state.ended) return;
  cancelDrag();
  hideGhost();
  state.ended = true;
  state.won = won;
  const used = state.mowers.filter((m) => m.used).length;
  const previousRank = rankInfo(progress);
  const previousUnlock = progress.unlocked;
  if (won) {
    progress = awardVictory(progress, state.level, used);
    saveProgress();
  }
  const rank = rankInfo(progress);
  const unlocks = Object.entries(plantTypes).filter(
    ([, p]) => p.unlock > previousUnlock && p.unlock <= progress.unlocked,
  );
  ui.messageTitle.textContent = won
    ? state.level === levels.length
      ? "全关卡通关！"
      : "第 " + state.level + " 关完成"
    : "僵尸突破了防线！";
  const stars = used === 0 ? 3 : used <= 2 ? 2 : 1;
  ui.messageStars.innerHTML = won
    ? [0, 1, 2].map((i) => `<span class="${i < stars ? "on" : ""}" style="--i:${i}">★</span>`).join("")
    : "";
  ui.messageCopy.innerHTML = won
    ? "击退 " +
      state.totalKilled +
      " 名敌人 · 星级经验 " +
      rank.xp +
      (unlocks.length
        ? `<span class="unlocks">${unlocks.map(([type, p]) => `<span><img src="${portraits[type]}" alt="" />新卡牌 · ${p.name}</span>`).join("")}</span>`
        : "") +
      (rank.rank > previousRank.rank ? `<span class="promotion">晋升「${rank.name}」！</span>` : "") +
      (!saveAvailable ? " 当前无法保存，请勿关闭页面。" : "")
    : "它们吃掉了你的花园……可以切换休闲难度。先种向日花，在预告行布置射手，搭配寒冰与坚果；紧急时使用樱桃或支援轰炸。";
  ui.messageRestart.textContent = won && state.level < levels.length ? "进入下一关 →" : "重试本关";
  ui.message.classList.toggle("defeat", !won);
  ui.message.classList.remove("hidden");
  audio.stinger(won ? "victory" : "defeat");
  if (won) {
    for (let i = 0; i < stars; i++) window.setTimeout(() => audio.play("star", { index: i }), 700 + i * 320);
    for (let i = 0; i < 6; i++)
      fx.emit("star", { x: -4 + i * 1.8, y: 3.4, count: 6, vy: -1, speed: [0.5, 1.5], life: [1.5, 2.4], size: [0.15, 0.25], color: [0xffe46a, 0xffffff, 0xb8f06a, 0xff9ac2], gravity: 1.5, spin: [-4, 4], fadeAt: 0.7 });
  } else fx.shake(0.6);
  window.setTimeout(() => {
    if (state.ended) audio.playMusic("menu");
  }, 4200);
  syncUi();
}

function setText(selector, text) {
  const el = typeof selector === "string" ? document.querySelector(selector) : selector;
  if (el.textContent !== text) el.textContent = text;
}

function syncUi() {
  setText(ui.wave, state.wave + "/" + levels[state.level - 1].waves);
  setText(ui.pauseIcon, state.paused ? "▶" : "II");
  ui.pauseButton.title = ui.pauseButton.ariaLabel = state.paused ? "继续" : "暂停";
  const mapOpen = !ui.campaign.classList.contains("hidden");
  ui.pauseButton.disabled = mapOpen || state.ended;
  ui.battlefield.classList.toggle("is-paused", state.paused && !mapOpen && !state.ended);
  setText("#level-label", state.level + " · " + levels[state.level - 1].name);
  setText("#rank-label", rankInfo(progress).name + " · " + levelThemes[state.level - 1].time);
  const remaining = waveCount(state.level, state.wave) - state.spawned;
  const nextRow =
    levels[state.level - 1].rows[(state.spawned + state.wave - 1) % levels[state.level - 1].rows.length] + 1;
  setText(
    "#battle-status",
    state.paused
      ? "已暂停 · 继续后恢复战斗"
      : state.ended
        ? "战斗结束"
        : state.phase !== "combat"
          ? (state.phase === "preparation" ? "准备布阵" : "波间补给 +75") +
            " · " +
            Math.ceil(state.phaseTimer) +
            " 秒后进攻 · 首敌第 " +
            nextRow +
            " 行"
          : remaining > 0
            ? "本波待出场 " + remaining + " · 场上 " + state.zombies.length + " · 下个敌人：第 " + nextRow + " 行"
            : "全部出场 · 剩余 " + state.zombies.length + " 名敌人",
  );
  document.querySelector("#wave-progress").value =
    (state.wave - 1 + state.spawned / waveCount(state.level, state.wave)) / levels[state.level - 1].waves;
  ui.seedCards.forEach((card) => {
    const type = card.dataset.plant;
    const def = plantTypes[type];
    const locked = def.unlock > progress.unlocked;
    const remainingCd = state.cardCooldowns[type] || 0;
    const cd = Math.ceil(remainingCd);
    card.classList.toggle("selected", type === state.selected && state.mode === "plant");
    card.classList.toggle("disabled", locked || state.sun < def.cost || cd > 0);
    card.classList.toggle("locked", locked);
    card.disabled = locked;
    card.style.setProperty("--cd", def.recharge ? (remainingCd / def.recharge).toFixed(3) : 0);
    setText(card.querySelector("em"), locked ? "第 " + def.unlock + " 关解锁" : cd ? cd + "s" : "");
  });
  document
    .querySelectorAll("[data-mode]")
    .forEach((button) => button.classList.toggle("selected", state.mode === button.dataset.mode));
  setText("#support-status", state.supportCooldown > 0 ? Math.ceil(state.supportCooldown) + "s" : "50 ☀");
  const help = {
    plant:
      plantTypes[state.selected].name + "：" + plantTypes[state.selected].tip + "。点击空格种植，也可拖放卡牌；数字键 1–9 快速选牌。",
    upgrade:
      "点击植物升到最高 Lv.3：伤害 +45%/级、攻速提升并回满生命。首次费用为原价的 60%；向日花加速产阳光。",
    shovel: "点击植物移除，返还累计投入阳光的 50%。",
    support: "点击任一行，立即对该行敌人造成 180 伤害；消耗 50 阳光，冷却 40 秒。",
  };
  setText(".hint", help[state.mode]);
}

function saveProgress() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(progress));
    saveAvailable = true;
  } catch {
    saveAvailable = false;
  }
}
function showMap() {
  cancelDrag();
  hideGhost();
  mapWasPaused = state.paused;
  state.paused = true;
  const rank = rankInfo(progress);
  document.querySelector("#campaign-rank").textContent =
    rank.name +
    " · " +
    rank.xp +
    " XP · 开局 +" +
    rank.bonusSun +
    " 阳光 / 伤害 +" +
    rank.rank * 5 +
    "%" +
    (rank.rank < ranks.length - 1 ? " · 距晋级 " + ((rank.rank + 1) * 160 - rank.xp) + " XP" : " · 已达最高段位");
  document.querySelector("#rank-fill").style.width = Math.min(100, ((rank.xp % 160) / 160) * 100) + "%";
  document.querySelector("#level-grid").innerHTML = levels
    .map((level, i) => {
      const n = i + 1;
      const locked = n > progress.unlocked;
      const types = [...level.types, ...(n === 6 ? ["giant"] : [])];
      const unlock = Object.entries(plantTypes).find(([, p]) => p.unlock === n && n > 1);
      return `<button class="level-card ${n === state.level ? "current" : ""} theme-${n}" data-level="${n}" ${locked ? "disabled" : ""}><span class="level-number">${String(n).padStart(2, "0")}<em>${levelThemes[i].time}</em></span><strong>${level.name}</strong><small>${level.subtitle}</small><span class="level-stars">${locked ? "通关前一关解锁" : "★".repeat(progress.stars[n] || 0) + "☆".repeat(3 - (progress.stars[n] || 0))}</span><span class="level-foes">${types.map((t) => `<img src="${zombiePortraits[t]}" alt="${zombieTypes[t].name}" title="${zombieTypes[t].name}" />`).join("")}${unlock ? `<i title="解锁 ${unlock[1].name}"><img src="${portraits[unlock[0]]}" alt="" /></i>` : ""}</span><small>${level.waves} 波 · ${types.map((t) => zombieTypes[t].name).join(" / ")}</small></button>`;
    })
    .join("");
  document.querySelectorAll("[data-level]").forEach((button) =>
    button.addEventListener("click", () => {
      audio.play("click");
      state.level = Number(button.dataset.level);
      resetGame();
    }),
  );
  ui.campaign.classList.remove("hidden");
  post.setMood(menuMood);
  document.querySelector("#save-note").textContent = saveAvailable
    ? "自动保存关卡与最佳星级 · 每星 40 XP，重玩仅补差额 · 每 160 XP 晋级"
    : "浏览器禁止存储：进度仅保留在本次页面中";
  refreshMusic();
  syncUi();
}
function closeMap() {
  ui.campaign.classList.add("hidden");
  state.paused = mapWasPaused;
  post.setMood(levelThemes[state.level - 1].mood);
  refreshMusic();
  syncUi();
}

function refreshMusic() {
  const mapOpen = !ui.campaign.classList.contains("hidden");
  if (mapOpen) audio.playMusic("menu");
  else if (!state.ended) audio.playMusic(levelThemes[state.level - 1].music);
  audio.setMuffled((state.paused && !mapOpen) || !ui.settings.classList.contains("hidden"));
}

function useTool(row, col) {
  const pos = cellToWorld(row, col);
  const plant = state.grid[row][col];
  const say = (text) => {
    floatingText(text, pos.x, pos.y + 0.4, "#ffe071");
    audio.play("invalid");
  };
  if (state.mode === "support") {
    if (state.supportCooldown > 0) return say("支援冷却中");
    if (state.sun < 50) return say("阳光不足");
    if (!state.zombies.some((z) => z.row === row)) return say("本行没有敌人");
    state.sun -= 50;
    state.supportCooldown = 40;
    audio.play("airstrike", { x: 2 });
    for (const zombie of [...state.zombies])
      if (zombie.row === row) {
        fx.emit("spark", { x: zombie.x + 0.6, y: zombie.baseY + 3, vx: -1.2, vy: -9, life: 0.3, size: 0.4, color: 0xffd27a, additive: true });
        explosion(zombie.x, zombie.baseY - 0.1, 0.6);
        hurtZombie(zombie, 180, { cause: "burn", sound: false });
      }
    floatingText("支援轰炸！", pos.x, pos.y + 0.4, "#ffb35a", { height: 0.45 });
  } else if (!plant) return say("请点击植物");
  else if (state.mode === "shovel") {
    const refund = Math.floor(plant.invested / 2);
    state.sun += refund;
    audio.play("dig", { x: pos.x });
    fx.emit("chunk", { x: pos.x, y: pos.y - 0.35, count: 10, speed: [0.8, 2], angle: [0.4, Math.PI - 0.4], life: 0.6, size: [0.05, 0.1], color: [0x6b4a2a, 0x8a6236], gravity: 6, spin: [-8, 8], floor: pos.y - 0.45 });
    removePlant(plant);
    floatingText("返还 +" + refund, pos.x, pos.y + 0.4, "#ffe071");
  } else if (state.mode === "upgrade") {
    if (plant.type === "bomb") return say("一次性武器不可升级");
    if (plant.level >= 3) return say("已达 Lv.3");
    const cost = upgradeCost(plant);
    if (state.sun < cost) {
      flashSunMeter();
      return say("需要 " + cost + " 阳光");
    }
    state.sun -= cost;
    plant.invested += cost;
    plant.level++;
    plant.maxHp = plantTypes[plant.type].hp * plantPower(plant);
    plant.hp = plant.maxHp;
    plant.anim.age = 0;
    setLevelPips(plant);
    audio.play("upgrade", { x: pos.x });
    fx.flash(plant.x, plant.baseY + 0.1, 0xfff0a0, 1.6, 0.45);
    fx.emit("star", { x: plant.x, y: plant.baseY - 0.2, count: 10, spreadX: 0.3, vy: 1.3, speed: [0.2, 0.6], life: [0.6, 1], size: [0.1, 0.18], color: [0xffe46a, 0xffffff], additive: true, spin: [-3, 3] });
    floatingText("升级 Lv." + plant.level, pos.x, pos.y + 0.55, "#ffe071");
  }
  syncUi();
}

const pipTextures = {};
function setLevelPips(plant) {
  if (plant.levelBadge) {
    plant.mesh.remove(plant.levelBadge);
    disposeMesh(plant.levelBadge);
  }
  if (!pipTextures[plant.level]) {
    const c = document.createElement("canvas");
    c.width = 128;
    c.height = 48;
    const ctx = c.getContext("2d");
    const count = plant.level - 1;
    ctx.font = "900 38px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = 7;
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#4a2f08";
    for (let i = 0; i < count; i++) {
      const x = 64 + (i - (count - 1) / 2) * 36;
      ctx.strokeText("★", x, 26);
      ctx.fillStyle = "#ffd84a";
      ctx.fillText("★", x, 26);
    }
    pipTextures[plant.level] = new THREE.CanvasTexture(c);
    pipTextures[plant.level].colorSpace = THREE.SRGBColorSpace;
  }
  const badge = plane(pipTextures[plant.level], 0.5, 0.19);
  badge.position.set(0, -0.48, 0.2);
  badge.renderOrder = 15;
  plant.mesh.add(badge);
  plant.levelBadge = badge;
}

function addHealthBar(entity, y) {
  const back = new THREE.Mesh(
    new THREE.PlaneGeometry(0.58, 0.07),
    new THREE.MeshBasicMaterial({ color: 0x1c2618, transparent: true, opacity: 0.85, depthTest: false }),
  );
  const fill = new THREE.Mesh(
    new THREE.PlaneGeometry(0.54, 0.04),
    new THREE.MeshBasicMaterial({ color: 0x9fea70, depthTest: false }),
  );
  back.position.set(0, y, 0.3);
  back.renderOrder = 15;
  fill.renderOrder = 16;
  fill.position.z = 0.01;
  back.add(fill);
  back.visible = false;
  entity.mesh.add(back);
  entity.healthBar = fill;
}
function updateHealthBar(entity) {
  const ratio = Math.max(0, entity.hp / entity.maxHp);
  entity.healthBar.parent.visible = ratio < 0.999;
  entity.healthBar.scale.x = Math.max(0.001, ratio);
  entity.healthBar.position.x = -0.27 * (1 - ratio);
  entity.healthBar.material.color.set(ratio < 0.3 ? 0xff7062 : ratio < 0.6 ? 0xffd25a : 0x9fea70);
}

// ---- settings ---------------------------------------------------------------

function setupSettings() {
  const music = document.querySelector("#music-volume");
  const sfx = document.querySelector("#sfx-volume");
  const quality = document.querySelector("#quality");
  music.value = Math.round(settings.music * 100);
  sfx.value = Math.round(settings.sfx * 100);
  quality.value = settings.quality;
  const commit = () => {
    settings.music = music.value / 100;
    settings.sfx = sfx.value / 100;
    settings.quality = quality.value;
    saveSettings(settings);
    audio.applySettings();
    syncSoundButton();
  };
  music.addEventListener("input", commit);
  sfx.addEventListener("input", commit);
  sfx.addEventListener("change", () => audio.play("sun"));
  quality.addEventListener("change", () => {
    commit();
    applyQuality();
  });
  let settingsWasPaused = false;
  document.querySelector("#settings-button").addEventListener("click", () => {
    audio.play("click");
    cancelDrag();
    settingsWasPaused = state.paused;
    state.paused = true;
    ui.settings.classList.remove("hidden");
    refreshMusic();
    syncUi();
  });
  document.querySelector("#settings-close").addEventListener("click", () => {
    audio.play("click");
    ui.settings.classList.add("hidden");
    state.paused = settingsWasPaused;
    refreshMusic();
    syncUi();
  });
  ui.soundButton.addEventListener("click", toggleMute);
  syncSoundButton();
}
function toggleMute() {
  settings.muted = !settings.muted;
  saveSettings(settings);
  audio.applySettings();
  if (!settings.muted) audio.play("click");
  syncSoundButton();
}
function syncSoundButton() {
  ui.soundButton.textContent = settings.muted ? "🔇" : "🔊";
  ui.soundButton.title = ui.soundButton.ariaLabel = settings.muted ? "开启声音 (M)" : "静音 (M)";
}
function applyQuality() {
  const coarse = window.matchMedia?.("(pointer: coarse)").matches;
  const high = settings.quality === "high" || (settings.quality === "auto" && !coarse);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, high ? 2 : 1.25));
  post.setQuality(high);
  resize();
}

// ---- helpers ---------------------------------------------------------------

function plane(texture, width, height, transparent = true) {
  return new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({
      map: texture,
      transparent,
      depthWrite: !transparent,
      alphaTest: transparent ? 0.02 : 0,
    }),
  );
}

function cellToWorld(row, col) {
  return {
    x: board.xMin + board.cellW * (col + 0.5),
    y: board.yMax - board.cellH * (row + 0.5),
  };
}

function rowDepth(row) {
  return 0.02 + row * 0.08;
}

function clearGroup(group) {
  for (const child of [...group.children]) {
    group.remove(child);
    disposeMesh(child);
  }
}

function disposeMesh(object) {
  object.traverse((child) => {
    if (child.geometry) child.geometry.dispose();
    if (child.material) {
      if (Array.isArray(child.material)) {
        child.material.forEach((material) => material.dispose());
      } else {
        if (child.material.map?.userData.owned) child.material.map.dispose();
        child.material.dispose();
      }
    }
  });
}

function resize() {
  const rect = canvas.getBoundingClientRect();
  const width = Math.max(1, rect.width);
  const height = Math.max(1, rect.height);
  renderer.setSize(width, height, false);
  post.setSize(width, height, renderer.getPixelRatio());
  const aspect = width / height;
  // Fit the playable lawn, mowers and enemy entrance instead of the decorative
  // 16 × 9 background. Preserve aspect ratio and all planting cells on resize.
  const viewHeight = Math.max(7.2, 13.6 / aspect);
  const viewWidth = viewHeight * aspect;
  camera.left = 0.4 - viewWidth / 2;
  camera.right = 0.4 + viewWidth / 2;
  camera.top = 0.05 + viewHeight / 2;
  camera.bottom = 0.05 - viewHeight / 2;
  camera.updateProjectionMatrix();
  fx.setPixelsPerUnit((height * renderer.getPixelRatio()) / viewHeight);
}

function getSunMeterWorldPosition() {
  const rect = ui.sunMeter.getBoundingClientRect();
  return screenToWorld(rect.left + rect.width / 2, rect.top + rect.height / 2, 2.2);
}

function screenToWorld(clientX, clientY, z = 0) {
  const rect = canvas.getBoundingClientRect();
  const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
  const ndcY = -(((clientY - rect.top) / rect.height) * 2 - 1);
  return new THREE.Vector3(ndcX, ndcY, 0).unproject(camera).setZ(z);
}

function render() {
  const [dx, dy] = fx.shakeOffset();
  camera.position.set(dx, dy, 10);
  post.render();
}
