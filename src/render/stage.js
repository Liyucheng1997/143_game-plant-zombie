import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { WARDENS, FOES, REACTIONS } from "../sim/data.js";
import { shared, creatureMaterial, Flock } from "./rig.js";
import { Atmosphere } from "./atmosphere.js";
import { Terrain, MARK } from "./terrain.js";
import { Post } from "./post.js";
import { Fx } from "./fx.js";
import { wardenPose, foePose, blinkFace } from "./animate.js";
import { wardenModels } from "./models/wardens.js";
import { foeModels } from "./models/foes.js";
import { BIOME_LOOK } from "./models/props.js";
import { join, sphere, cone, cyl, crystal } from "./geo.js";

export { MARK, BIOME_LOOK };
const V = THREE.Vector3;
const rand = (a, b) => a + Math.random() * (b - a);
const EL = Object.fromEntries(Object.entries({ thorn: 0xc6f075, water: 0x6fd8ff, frost: 0xc4f0ff, fire: 0xff8a3c, volt: 0xd0a8ff, spore: 0xc6ea4a, heavy: 0xffd9a0, wind: 0xd6fff0, light: 0xffe9a0 }));
const LV_SCALE = [1.06, 1.17, 1.28];
const FOE_SCALE = { scuttler: 1.05, springer: 1.02, kettle: 1.05, moth: 1.1, saw: 1.05, mender: 1.0, brood: 1.05, magnet: 1.05, dredger: 0.95, bell: 1, sun: 1 };

const shotModels = {
  thorn: () => ({ parts: { body: { shape: join(cone(0.06, 0.42, 6).rot(Math.PI / 2, 0, 0).paint(0xffe59a).glow(1).move(0, 0, 0.18), cyl(0.02, 0.02, 0.4, 5).rot(Math.PI / 2, 0, 0).paint(0x9fd850).move(0, 0, -0.14)) } } }),
  shard: () => ({ parts: { body: { shape: crystal(0.09, 0.55, 5).paint(0xbfefff).glow(1, 0.1).rot(Math.PI / 2, 0, 0).move(0, 0, -0.25) } } }),
  water: () => ({ parts: { body: { shape: join(sphere(0.19, 16).paint(0x5fd0ff).mat(0.5, 0, 0.08), sphere(0.1, 10).paint(0xe0fbff).glow(1).move(0.05, 0.06, 0.03)) } } }),
  spore: () => ({ parts: { body: { shape: join(sphere(0.17, 14).paint(0xb05aa8), [...Array(8)].map((_, i) => sphere(0.06, 8).paint(0xd6ff6a).glow(1.6).move(0.15, 0, 0).rot(0, i * 0.785, (i % 3) * 0.7 - 0.7))) } } }),
  star: () => ({ parts: { body: { shape: join(crystal(0.42, 1.2, 5).paint(0xffe6a0).glow(2.4).move(0, -0.5, 0), crystal(0.22, 0.8, 4).paint(0xffffff).glow(3).rot(0, 0, 1.57).move(0.4, 0.1, 0), crystal(0.22, 0.8, 4).paint(0xffffff).glow(3).rot(0, 0, -1.57).move(-0.4, 0.1, 0)) } } }),
};

export class Stage {
  constructor(canvas, settings) {
    this.canvas = canvas;
    this.settings = settings;
    this.sound = () => {};
    this.label = () => {};
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" }));
    r.toneMapping = THREE.NeutralToneMapping;
    r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(r);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.camera = new THREE.PerspectiveCamera(34, 1, 0.5, 400);
    this.post = new Post(r, this.scene, this.camera);
    this.cam = { x: 0, z: 0, yaw: 0, pitch: 0.9, dist: 24, gx: 0, gz: 0, gyaw: 0, gpitch: 0.9, gdist: 24, min: 9, max: 34, cine: 0 };
    this.time = 0;
    this.mat = creatureMaterial();
    this.fx = new Fx(this.scene);
    this.wardenFlocks = {};
    this.foeFlocks = {};
    this.shotFlocks = {};
    this.wardenViews = new Map();
    this.foeViews = new Map();
    this.shotViews = new Map();
    this.zoneViews = new Map();
    this.leaving = [];
    this.ghost = null;
    this.#bars();
  }
  // Build every model up front; `tick` lets the loading screen breathe.
  async build(tick) {
    const jobs = [
      ...Object.entries(wardenModels).map(([k, make]) => () => (this.wardenFlocks[k] = new Flock(this.scene, make(), 64, this.mat))),
      ...Object.entries(foeModels).map(([k, make]) => () => (this.foeFlocks[k] = new Flock(this.scene, make(), FOES[k].boss ? 6 : k === "scuttler" ? 160 : 70, this.mat))),
      ...Object.entries(shotModels).map(([k, make]) => () => (this.shotFlocks[k] = new Flock(this.scene, make(), 120, this.mat, { shadow: false }))),
    ];
    for (let i = 0; i < jobs.length; i++) {
      jobs[i]();
      await tick((i + 1) / jobs.length);
    }
    this.portraits = this.#portraits();
  }
  #portraits() {
    const canvas = document.createElement("canvas");
    const r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
    r.setSize(220, 220, false);
    r.toneMapping = THREE.NeutralToneMapping;
    const scene = new THREE.Scene();
    scene.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.5;
    const key = new THREE.DirectionalLight(0xfff0d8, 3);
    key.position.set(2, 4, 5);
    const rim = new THREE.DirectionalLight(0x9fc4ff, 2.2);
    rim.position.set(-4, 3, -4);
    scene.add(key, rim, new THREE.HemisphereLight(0xcfe4ff, 0x6a5a48, 0.9));
    const cam = new THREE.PerspectiveCamera(20, 1, 0.1, 50);
    const mat = creatureMaterial({ instanced: false });
    const out = {};
    for (const [k, flock] of [...Object.entries(this.wardenFlocks), ...Object.entries(this.foeFlocks)]) {
      const root = new THREE.Group();
      const nodes = {};
      for (const [name, part] of Object.entries(flock.model.parts)) {
        if (/^(lv2|evo[AB])$/.test(name)) continue;
        const n = part.shape ? new THREE.Mesh(part.shape.g, mat) : new THREE.Group();
        n.position.set(...(part.at || [0, 0, 0]));
        (part.parent ? nodes[part.parent] : root).add(n);
        nodes[name] = n;
      }
      const box = new THREE.Box3().setFromObject(root);
      const size = box.getSize(new V());
      const mid = box.getCenter(new V());
      root.rotation.y = 0.42;
      scene.add(root);
      const d = (Math.max(size.y, size.x * 0.82) / 2 / Math.tan(Math.PI / 18)) * 1.13;
      cam.position.set(0, mid.y + d * 0.2, d);
      cam.lookAt(0, mid.y, 0);
      r.render(scene, cam);
      out[k] = canvas.toDataURL("image/png");
      scene.remove(root);
    }
    r.dispose();
    r.forceContextLoss();
    return out;
  }

  applyQuality() {
    const q = this.settings.quality;
    const r = this.renderer;
    const shadow = q === "low" ? 1024 : q === "mid" ? 1536 : 2048;
    if (this.sky && this.sky.sun.shadow.mapSize.x !== shadow) {
      this.sky.sun.shadow.mapSize.set(shadow, shadow);
      this.sky.sun.shadow.map?.dispose();
      this.sky.sun.shadow.map = null;
    }
    this.fx.scale = q === "low" ? 0.45 : q === "mid" ? 0.75 : 1;
    this.post.bloom.enabled = q !== "low";
    this.post.u.uTilt.value = q === "low" || !this.settings.lens ? 0 : 1;
    this.dpr = Math.min(window.devicePixelRatio || 1, q === "low" ? 1 : q === "mid" ? 1.25 : 1.75);
    r.setPixelRatio(this.dpr);
    this.resize();
  }
  resize() {
    const w = this.canvas.clientWidth || innerWidth;
    const h = this.canvas.clientHeight || innerHeight;
    this.w = w;
    this.h = h;
    this.renderer.setSize(w, h, false);
    this.post.resize(w, h, this.dpr || 1);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.frameIsland(false);
  }

  load(world) {
    this.unload();
    this.world = world;
    const look = (this.look = BIOME_LOOK[world.def.biome || "moss"]);
    this.sky = new Atmosphere(this.scene, look);
    this.terrain = new Terrain(this.scene, world, look, this.settings.quality === "low" ? 0.35 : this.settings.quality === "mid" ? 0.7 : 1);
    for (const w of world.wardens) this.#addWarden(w);
    this.applyQuality();
    this.frameIsland(true);
  }
  unload() {
    this.sky?.dispose();
    this.terrain?.dispose();
    for (const [w, v] of this.wardenViews) this.#dropWarden(w, v);
    for (const v of this.foeViews.values()) v.flock.remove(v.item);
    for (const v of this.leaving) v.flock.remove(v.item);
    for (const v of this.shotViews.values()) v.flock.remove(v.item);
    for (const v of this.zoneViews.values()) v.patch.free();
    this.wardenViews.clear();
    this.foeViews.clear();
    this.shotViews.clear();
    this.zoneViews.clear();
    this.leaving = [];
    this.setGhost(null);
    this.selected = null;
  }
  #dropWarden(w, v) {
    v.flock.remove(v.item);
    v.beams?.forEach((b) => b.free());
  }

  // ---- camera -----------------------------------------------------------

  frameIsland(snap) {
    if (!this.world) return;
    const R = this.world.def.radius * 1.62;
    const aspect = this.w / this.h;
    const tan = Math.tan((this.camera.fov * Math.PI) / 360);
    const fit = Math.max(R / tan / aspect, (R * 0.76) / tan) * 1.06;
    const c = this.cam;
    c.max = fit * 1.35;
    if (snap || !this.framed) {
      c.gdist = fit;
      c.gx = 0;
      c.gz = R * 0.06;
      c.gyaw = 0;
      c.gpitch = 0.76;
      Object.assign(c, { x: c.gx, z: c.gz, yaw: c.gyaw - 0.5, pitch: 0.5, dist: fit * 1.5 });
      this.framed = true;
    } else c.gdist = Math.min(c.gdist, c.max);
  }
  orbit(dx, dy) {
    this.cam.gyaw -= dx * 0.005;
    this.cam.gpitch = THREE.MathUtils.clamp(this.cam.gpitch + dy * 0.004, 0.32, 1.42);
  }
  pan(dx, dy) {
    const c = this.cam;
    const k = (c.gdist * 2 * Math.tan((this.camera.fov * Math.PI) / 360)) / this.h;
    const s = Math.sin(c.yaw);
    const o = Math.cos(c.yaw);
    c.gx -= (dx * o + dy * s) * k;
    c.gz -= (-dx * s + dy * o) * k;
    const R = this.world.def.radius * 1.5;
    const len = Math.hypot(c.gx, c.gz);
    if (len > R) { c.gx *= R / len; c.gz *= R / len; }
  }
  zoom(f) {
    this.cam.gdist = THREE.MathUtils.clamp(this.cam.gdist * f, this.cam.min, this.cam.max);
  }
  #camera(dt) {
    const c = this.cam;
    const k = 1 - Math.exp(-dt * (c.cine ? 1.6 : 9));
    if (c.cine) c.gyaw = -0.12 + Math.sin(this.time * 0.07) * 0.3;
    for (const a of ["x", "z", "yaw", "pitch", "dist"]) c[a] += (c["g" + a] - c[a]) * k;
    const s = this.settings.shake ? this.fx.shake : 0;
    const sx = (Math.sin(this.time * 47) + Math.sin(this.time * 31.7)) * s * 0.12;
    const sy = (Math.sin(this.time * 53) + Math.cos(this.time * 37.1)) * s * 0.1;
    const h = Math.sin(c.pitch) * c.dist;
    const f = Math.cos(c.pitch) * c.dist;
    this.camera.position.set(c.x + Math.sin(c.yaw) * f + sx, h + 0.6 + sy, c.z + Math.cos(c.yaw) * f);
    this.camera.lookAt(c.x + sx * 0.5, 0.6 + (c.lift || 0), c.z);
    this.camera.updateMatrixWorld();
    if (this.scene.fog) {
      this.scene.fog.near = c.dist + 9;
      this.scene.fog.far = c.dist + 85;
    }
  }
  pick(px, py) {
    const ray = (this.ray ||= new THREE.Raycaster());
    ray.setFromCamera(new THREE.Vector2((px / this.w) * 2 - 1, -(py / this.h) * 2 + 1), this.camera);
    const { origin: o, direction: d } = ray.ray;
    let best = null;
    let top = Infinity;
    for (const t of this.world.tiles) {
      const y = this.terrain.y[t.i];
      const k = (y - o.y) / d.y;
      if (k < 0 || k > top) continue;
      const x = Math.abs(o.x + d.x * k - t.x);
      const z = Math.abs(o.z + d.z * k - t.z);
      if (x < 0.87 && z + x * 0.5774 < 1.0) { best = t; top = k; }
    }
    const k = (0.3 - o.y) / d.y;
    return { tile: best, x: best ? o.x + d.x * top : o.x + d.x * k, z: best ? o.z + d.z * top : o.z + d.z * k };
  }
  // Prefer a warden whose body is under the pointer over the tile behind it.
  pickWarden(px, py) {
    let best = null;
    let near = 34 * (24 / this.cam.dist);
    for (const w of this.world.wardens) {
      const p = this.project(w.x, this.terrain.y[w.tile] + 0.7, w.z);
      const d = Math.hypot(p.x - px, p.y - py);
      if (d < near) { near = d; best = w; }
    }
    return best;
  }
  project(x, y, z) {
    const v = (this.tmp ||= new V()).set(x, y, z).project(this.camera);
    return { x: ((v.x + 1) / 2) * this.w, y: ((1 - v.y) / 2) * this.h, behind: v.z > 1 };
  }

  // ---- previews ---------------------------------------------------------

  setGhost(kind, tile, ok = true) {
    if (this.ghost && (this.ghost.kind !== kind || !tile)) {
      this.ghost.flock.remove(this.ghost.item);
      this.ghost = null;
    }
    if (!kind || !tile) return;
    if (!this.ghost) {
      const flock = this.wardenFlocks[kind];
      const item = flock.add();
      for (const n of ["lv2", "evoA", "evoB"]) if (item.p[n]) item.p[n].visible = false;
      this.ghost = { kind, flock, item };
    }
    this.ghost.tile = tile;
    this.ghost.ok = ok;
  }
  setRange(tile, r) {
    const u = this.terrain.u.uRange.value;
    if (!tile) u.set(0, 0, 0, 0);
    else u.set(tile.x, tile.z, r, 1);
  }
  setAim(x, z, r, color) {
    const u = this.terrain.u.uAim.value;
    if (!r) u.set(0, 0, 0, 0);
    else {
      u.set(x, z, r, 1);
      this.terrain.u.uAimC.value.set(color);
    }
  }

  // ---- health bars ------------------------------------------------------

  #bars() {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.barP = new THREE.InstancedBufferAttribute(new Float32Array(300 * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.barI = new THREE.InstancedBufferAttribute(new Float32Array(300 * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("aP", this.barP);
    g.setAttribute("aI", this.barI);
    this.barG = g;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false,
      vertexShader: "attribute vec4 aP; attribute vec3 aI; varying vec2 vU; varying vec3 vI; varying float vW; void main(){ vU = position.xy; vI = aI; vW = aP.w; vec4 v = viewMatrix * vec4(aP.xyz,1.); v.xy += position.xy * vec2(aP.w, .062); gl_Position = projectionMatrix * v; }",
      fragmentShader: `varying vec2 vU; varying vec3 vI; varying float vW;
        void main(){ vec2 p = vU * vec2(vW, .062); vec2 q = abs(p) - vec2(vW - .062, 0.); float d = length(vec2(max(q.x, 0.), q.y)); if (d > .062) discard;
          float x = vU.x * .5 + .5; vec3 c = vI.y > 1.5 ? vec3(1.,.72,.25) : vI.y > .5 ? vec3(1.,.36,.2) : mix(vec3(1.,.3,.2), vec3(.45,.95,.5), smoothstep(.2,.7,vI.x));
          vec3 o = vec3(.03,.03,.05); if (d < .04) o = x < vI.x ? c * (1.05 + .35 * vU.y) : x < vI.z ? vec3(1.) : vec3(.1,.1,.13); gl_FragColor = vec4(o, .92); }`,
    }));
    m.frustumCulled = false;
    m.renderOrder = 20;
    this.barMesh = m;
    this.scene.add(m);
    this.barN = 0;
  }
  #bar(x, y, z, w, ratio, kind, ghost) {
    if (this.barN >= 300) return;
    this.barP.setXYZW(this.barN, x, y, z, w);
    this.barI.setXYZ(this.barN, ratio, kind, ghost);
    this.barN++;
  }

  // ---- world sync -------------------------------------------------------

  #addWarden(w) {
    const flock = this.wardenFlocks[w.kind];
    const item = flock.add();
    this.wardenViews.set(w, { flock, item, act: 9, born: 0, s: Math.random() * 6.28, yaw: 0.4, aim: null, grow: 1, bar: 1 });
    this.#dress(w);
  }
  #dress(w) {
    const { p } = this.wardenViews.get(w).item;
    p.lv2.visible = w.level >= 2;
    p.evoA.visible = w.level >= 3 && w.evo === 0;
    p.evoB.visible = w.level >= 3 && w.evo === 1;
  }
  #wardenY(w) {
    return this.terrain.y[w.tile] - (this.world.tiles[w.tile].kind === "water" ? -0.12 : 0);
  }
  #foeTop(f) {
    const v = this.foeViews.get(f);
    return (v ? v.y : f.y) + (FOES[f.type].fly ? 1.3 : f.size * 1.1);
  }

  events(list) {
    const { fx } = this;
    for (const e of list) {
      switch (e.type) {
        case "place": {
          this.#addWarden(e.w);
          const y = this.#wardenY(e.w);
          fx.emit({ x: e.w.x, y: y + 0.1, z: e.w.z, n: 22, color: [this.look.blade[1], this.look.leaf[1], this.look.flower[1]], shape: 3, solid: true, speed: [1.2, 3], up: 1, g: 5, size: [0.05, 0.11], life: [0.5, 1.1], spin: 6, floor: y });
          fx.ring(e.w.x, y, e.w.z, 1.3, EL[WARDENS[e.w.kind].element]);
          this.sound("plant", e.w.x);
          this.terrain.refresh();
          break;
        }
        case "upgrade": {
          const v = this.wardenViews.get(e.w);
          v.grow = 0;
          this.#dress(e.w);
          const y = this.#wardenY(e.w);
          const c = EL[WARDENS[e.w.kind].element];
          fx.ring(e.w.x, y, e.w.z, 1.7, c, 0.8);
          fx.emit({ x: e.w.x, y, z: e.w.z, n: 40, r: 0.6, h: 0.4, color: [c, 0xffffff], vy: 2.2, speed: [0.1, 0.5], size: [0.05, 0.12], life: [0.7, 1.4], g: 0.6 });
          fx.flash(e.w.x, y + 1, e.w.z, c, 34, 0.7);
          this.sound(e.w.level === 3 ? "evolve" : "upgrade", e.w.x);
          break;
        }
        case "sell":
        case "fall": {
          const v = this.wardenViews.get(e.w);
          if (v) {
            this.wardenViews.delete(e.w);
            v.beams?.forEach((b) => b.free());
            v.mode = e.type;
            v.t = 0;
            this.leaving.push(v);
          }
          const y = this.#wardenY(e.w);
          fx.emit({ x: e.w.x, y: y + 0.5, z: e.w.z, n: 26, color: [this.look.leaf[1], this.look.blade[1]], shape: 3, solid: true, speed: [0.8, 2.6], up: 1, g: 3, size: [0.05, 0.12], life: [0.7, 1.5], spin: 6, floor: y });
          if (e.type === "fall") fx.shake = Math.max(fx.shake, 0.5);
          this.sound(e.type === "fall" ? "fall" : "dig", e.w.x);
          this.terrain.refresh();
          break;
        }
        case "terraform": {
          const { tile } = e;
          this.terrain.refresh();
          fx.emit({ x: tile.x, y: this.terrain.y[tile.i], z: tile.z, n: 26, r: 0.9, color: this.look.cliff[1], shape: 2, solid: true, speed: [0.4, 1.4], up: 0.6, size: [0.16, 0.34], grow: 1.8, life: [0.5, 1.1], alpha: 0.6, spin: 1 });
          fx.shake = Math.max(fx.shake, 0.25);
          this.sound("terra", tile.x);
          break;
        }
        case "clear":
          this.terrain.refresh();
          fx.emit({ x: e.tile.x, y: this.terrain.y[e.tile.i] + 0.6, z: e.tile.z, n: 26, r: 0.4, h: 0.6, color: e.ob === "tree" ? this.look.leaf : this.look.cliff[1], shape: e.ob === "tree" ? 3 : 2, solid: true, speed: [0.8, 2.2], up: 1, g: 4, size: [0.07, 0.15], life: [0.6, 1.2], spin: 5 });
          this.sound("dig", e.tile.x);
          break;
        case "ley":
          this.terrain.refresh();
          break;
        case "night":
          this.sky.setNight(true);
          this.sound("nightfall");
          break;
        case "dawn":
        case "won":
          this.sky.setNight(false);
          break;
        case "spawn": {
          const f = e.f;
          const flock = this.foeFlocks[f.type];
          const item = flock.add();
          const y = this.terrain.ground(f.tile);
          this.foeViews.set(f, { flock, item, y, yaw: Math.PI / 2 - f.dir, walk: Math.random() * 3, born: 0, hit: 0, cast: 0, px: f.x, pz: f.z, bar: 1, s: Math.random() * 6 });
          if (f.elite) item.tint.set(1.6, 1.25, 0.6);
          fx.emit({ x: f.x, y: y + 0.8, z: f.z, n: f.boss ? 60 : 10, r: 0.4, h: 0.6, color: [0xff5a1e, 0xffa050], shape: 1, speed: [1, 3.4], up: 0.8, size: [0.05, 0.1], life: [0.3, 0.7], bright: 1.8 });
          if (f.boss) {
            fx.shake = 1.2;
            fx.ring(f.x, y, f.z, 5, 0xff6a2a, 1.2);
            this.sound("boss", f.x);
          } else this.sound("spawn", f.x);
          break;
        }
        case "die":
          this.#die(e);
          break;
        case "leak": {
          const v = this.foeViews.get(e.f);
          if (v) { this.foeViews.delete(e.f); v.mode = "leak"; v.t = 0; this.leaving.push(v); }
          const H = this.world.heartTile;
          this.post.hurt = Math.min(1, 0.45 + e.toll * 0.12);
          fx.shake = Math.min(1.6, 0.5 + e.toll * 0.15);
          fx.bubble(H.x, 1.6, H.z, 2.6, 0xff4a2a, 0.7);
          fx.emit({ x: H.x, y: 3, z: H.z, n: 40, r: 1, h: 1.2, color: this.look.leaf, shape: 3, solid: true, speed: [0.4, 1.6], g: 1.4, size: [0.08, 0.15], life: [1.2, 2.4], spin: 4 });
          this.sound("leak", H.x);
          this.label({ text: "-" + e.toll, x: H.x, y: 3.4, z: H.z, color: "#ff6a55", big: true });
          break;
        }
        case "fire": {
          const v = this.wardenViews.get(e.w);
          if (v) v.act = 0;
          this.#fire(e, e.w);
          break;
        }
        case "focus":
          this.sound("focus", e.w.x);
          break;
        case "arc": {
          const a = e.w ? new V(e.w.x, this.#wardenY(e.w) + 1.2 * LV_SCALE[e.w.level - 1], e.w.z) : new V(e.from.x, this.#foeTop(e.from) - 0.2, e.from.z);
          const b = new V(e.to.x, this.#foeTop(e.to) - 0.25, e.to.z);
          if (e.kind === "strike") {
            fx.bolt(new V(b.x + rand(-0.8, 0.8), 13, b.z + rand(-0.8, 0.8)), b, 0xffe6a0, 0.12, 0.32, 4);
            fx.flash(b.x, b.y + 1, b.z, 0xfff0c0, 90, 0.3);
            fx.shake = Math.max(fx.shake, 0.3);
          } else fx.bolt(a, b, e.kind === "shock" ? 0x8ad8ff : 0xc89bff, e.kind === "shock" ? 0.035 : 0.05, 0.22, 1);
          fx.emit({ x: b.x, y: b.y, z: b.z, n: 6, color: [0xf0e0ff, 0xc89bff], shape: 1, speed: [1.5, 4], up: 0.8, size: [0.05, 0.09], life: [0.15, 0.35], bright: 2 });
          break;
        }
        case "rail": {
          const y = this.#wardenY(e.w) + 0.75;
          const from = new V(e.w.x, y, e.w.z);
          const to = new V(e.x2, y - 0.25, e.z2);
          fx.shot(from, to, 0xffd98a, 0.09, 0.35);
          const n = 16;
          for (let i = 1; i < n; i++) { const k = i / n; fx.emit({ x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k, z: from.z + (to.z - from.z) * k, color: 0xffe6b0, shape: 0, speed: [0.1, 0.5], size: [0.05, 0.1], life: [0.2, 0.5] }); }
          break;
        }
        case "hit":
          this.#hit(e);
          break;
        case "react":
          this.#react(e);
          break;
        case "burst":
          fx.bubble(e.x, e.y + 0.4, e.z, e.r, 0xe6ff7a, 0.5, 1.8);
          fx.ring(e.x, this.#groundAt(e.x, e.z), e.z, e.r * 1.15, 0xd6f25a, 0.6);
          fx.emit({ x: e.x, y: e.y + 0.4, z: e.z, n: 34, r: 0.4, color: [0xffb03a, 0xe6ff7a, 0xff6a2a], speed: [2, 6], up: 0.7, drag: 4, size: [0.16, 0.36], grow: 0.4, life: [0.3, 0.7], bright: 1.3 });
          fx.emit({ x: e.x, y: e.y + 0.3, z: e.z, n: 12, r: 0.6, color: 0x5a5240, shape: 2, solid: true, speed: [0.6, 1.6], up: 0.9, size: [0.3, 0.6], grow: 1.8, life: [0.7, 1.4], alpha: 0.5 });
          fx.flash(e.x, e.y + 1, e.z, 0xffc05a, 70, 0.4);
          fx.shake = Math.max(fx.shake, 0.45);
          this.sound("explode", e.x);
          break;
        case "impact":
          this.#impact(e);
          break;
        case "bite": {
          const v = this.foeViews.get(e.f);
          if (v) v.hit = 1;
          const y = this.#wardenY(e.w) + 0.5;
          fx.emit({ x: (e.f.x + e.w.x) / 2, y, z: (e.f.z + e.w.z) / 2, n: 8, color: [0xffb060, 0xfff0c0], shape: 1, speed: [1.5, 4], up: 0.8, g: 6, size: [0.04, 0.08], life: [0.2, 0.5], bright: 1.6 });
          this.sound(e.f.type === "saw" ? "saw" : "bite", e.w.x);
          break;
        }
        case "mend": {
          const v = this.foeViews.get(e.f);
          if (v) v.cast = 1;
          for (const o of e.healed) fx.emit({ x: o.x, y: this.#foeTop(o) - 0.4, z: o.z, n: 7, r: 0.25, color: 0x8dff9a, vy: 1, speed: [0.1, 0.4], size: [0.06, 0.12], life: [0.5, 0.9] });
          fx.ring(e.f.x, this.#groundAt(e.f.x, e.f.z), e.f.z, 2.8, 0x8dff9a, 0.7, 0.08);
          this.sound("heal", e.f.x);
          break;
        }
        case "slam": {
          const v = this.foeViews.get(e.f);
          if (v) v.cast = 1;
          const y = this.#groundAt(e.f.x, e.f.z);
          fx.ring(e.f.x, y, e.f.z, e.r * 1.1, 0xff8a3a, 0.8);
          fx.emit({ x: e.f.x, y, z: e.f.z, n: 44, r: 1.6, color: this.look.cliff[1], shape: 2, solid: true, speed: [1.5, 4], up: 0.5, drag: 3, size: [0.25, 0.55], grow: 1.6, life: [0.6, 1.3], alpha: 0.65 });
          fx.shake = 1.4;
          this.#wave(e.f.x, y, e.f.z);
          this.sound("slam", e.f.x);
          break;
        }
        case "toll": {
          const v = this.foeViews.get(e.f);
          if (v) v.cast = 1;
          const y = this.#groundAt(e.f.x, e.f.z);
          for (let i = 0; i < 3; i++) fx.ring(e.f.x, y + i * 0.5, e.f.z, e.r * (0.7 + i * 0.25), 0x9fffe0, 0.9 + i * 0.25, 0.06);
          fx.bubble(e.f.x, y + 2, e.f.z, e.r, 0x9fffe0, 1.1);
          this.#wave(e.f.x, y + 2, e.f.z);
          this.sound("toll", e.f.x);
          break;
        }
        case "lance": {
          const v = this.foeViews.get(e.f);
          if (v) v.cast = 1;
          const a = new V(e.f.x, (v?.y ?? 0) + 1.8, e.f.z);
          const b = new V(e.w.x, this.#wardenY(e.w) + 0.6, e.w.z);
          fx.shot(a, b, 0xffa03a, 0.22, 0.6);
          fx.flash(b.x, b.y + 0.6, b.z, 0xffa03a, 80, 0.5);
          fx.emit({ x: b.x, y: b.y, z: b.z, n: 26, color: [0xffd080, 0xff7a2a], shape: 1, speed: [2, 6], up: 0.9, g: 5, size: [0.06, 0.12], life: [0.3, 0.7], bright: 2 });
          fx.shake = Math.max(fx.shake, 0.7);
          this.sound("lance", b.x);
          break;
        }
        case "enrage":
          fx.bubble(e.f.x, this.#groundAt(e.f.x, e.f.z) + 1.3, e.f.z, 3, 0xff4a1a, 0.9, 2);
          fx.shake = 1;
          this.sound("roar", e.f.x);
          break;
        case "eclipse":
          fx.bubble(e.f.x, 2, e.f.z, 5, 0x6a3aff, 1.6, 2);
          this.post.flash = 0.18;
          fx.shake = 1.4;
          this.sound("roar", e.f.x);
          break;
        case "block":
          if (Math.random() < 0.15) fx.bubble(e.f.x, 1.9, e.f.z, 1.7, 0x9a7aff, 0.3);
          break;
        case "spell":
          this.sound(e.id === "star" ? "starfall" : e.id === "rain" ? "rainsong" : "lull", e.x);
          if (e.id === "lull") {
            const H = this.world.heartTile;
            fx.ring(H.x, 0.6, H.z, 18, 0xa8c4ff, 1.8, 0.05);
            this.#wave(H.x, 1, H.z);
          }
          break;
        case "hurt": {
          const v = this.wardenViews.get(e.w);
          if (v) v.hurt = 1;
          break;
        }
        default:
          break;
      }
    }
  }
  #wave(x, y, z) {
    const p = this.project(x, y, z);
    this.post.shock(p.x / this.w, 1 - p.y / this.h, 1);
  }
  #groundAt(x, z) {
    const t = this.world.tileAt(x, z);
    return t ? Math.max(-0.12, this.terrain.y[t.i]) : 0;
  }
  #fire(e, w) {
    const { fx } = this;
    const y = this.#wardenY(w);
    const cx = Math.cos(w.aim);
    const cz = Math.sin(w.aim);
    if (w.kind === "thorn") {
      fx.emit({ x: w.x + cx * 0.5, y: y + 0.7, z: w.z + cz * 0.5, n: e.heavy ? 14 : 4, color: 0xe6ffa0, shape: 1, speed: [1, 3], vx: cx * 2, vz: cz * 2, size: [0.04, 0.08], life: [0.12, 0.28], bright: 1.5 });
      this.sound(e.heavy ? "rail" : "thorn", w.x);
    } else if (w.kind === "dew") {
      fx.emit({ x: w.x, y: y + 1.2, z: w.z, n: 16, r: 0.35, color: [0xbfefff, 0xfff4c0], vy: 1.3, speed: [0.2, 0.9], size: [0.06, 0.13], life: [0.7, 1.3], g: 0.5 });
      if (w.evo === 1) fx.ring(w.x, y, w.z, w.s.range, 0xcab8ff, 1, 0.06);
      this.label({ text: "+" + e.gain, x: w.x, y: y + 1.9, z: w.z, color: "#ffe9a0", dew: true });
      this.sound("dew", w.x);
    } else if (w.kind === "tide") {
      fx.emit({ x: w.x + cx * 0.7, y: y + 0.6, z: w.z + cz * 0.7, n: 10, color: [0xc8fbff, 0x6fd8ff], shape: 5, speed: [0.6, 1.8], vx: cx * 2.2, vz: cz * 2.2, vy: 1, g: 5, size: [0.03, 0.07], life: [0.25, 0.5] });
      this.sound("tide", w.x);
    } else if (w.kind === "stone") {
      fx.ring(w.x, y, w.z, e.r, 0xffcf8a, 0.5, 0.18, 1.1);
      fx.emit({ x: w.x + cx * 0.7, y, z: w.z + cz * 0.7, n: 16, r: 0.7, color: this.look.cliff[1], shape: 2, solid: true, speed: [0.8, 2.4], up: 0.6, drag: 3, size: [0.16, 0.36], grow: 1.6, life: [0.4, 0.9], alpha: 0.6 });
      fx.shake = Math.max(fx.shake, 0.18);
      this.sound("smash", w.x);
    } else if (w.kind === "frost") {
      if (!e.shards) {
        fx.ring(w.x, y, w.z, e.r, e.deep ? 0xffffff : 0x9fdcff, 0.75, 0.12, e.deep ? 2.4 : 1.2);
        fx.emit({ x: w.x, y: y + 0.6, z: w.z, n: 24, color: [0xe6f8ff, 0x9fdcff], shape: 0, speed: [2.4, 4.4], up: 0.25, drag: 2.2, size: [0.05, 0.12], life: [0.5, 1] });
      }
      this.sound("frost", w.x);
    } else if (w.kind === "spore") {
      fx.emit({ x: w.x, y: y + 1.25, z: w.z, n: 12, color: 0xc6ea4a, shape: 2, solid: true, vy: 1.6, speed: [0.2, 0.8], size: [0.14, 0.28], grow: 2, life: [0.4, 0.9], alpha: 0.6 });
      this.sound("mortar", w.x);
    } else if (w.kind === "volt") this.sound(e.strike ? "thunder" : "zap", w.x);
    else if (w.kind === "gale") {
      for (let i = 0; i < 26; i++) {
        const a = w.aim + rand(-0.7, 0.7);
        const s = rand(4, 8);
        fx.emit({ x: w.x + Math.cos(a) * 0.4, y: y + rand(0.3, 1.3), z: w.z + Math.sin(a) * 0.4, color: 0xe6fff4, shape: i % 4 ? 1 : 3, vx: Math.cos(a) * s, vz: Math.sin(a) * s, drag: 1.8, size: [0.05, 0.1], life: [0.35, 0.7], alpha: 0.7, spin: 5 });
      }
      this.sound("gale", w.x);
    } else if (w.kind === "cinder") this.sound("flame", w.x);
  }
  #impact(e) {
    const { fx } = this;
    const y = this.#groundAt(e.x, e.z);
    if (e.kind === "water") {
      fx.ring(e.x, y, e.z, e.r, 0x8ee8ff, 0.5, 0.16, 1.1);
      fx.emit({ x: e.x, y: y + 0.2, z: e.z, n: 22, r: 0.2, color: [0xd8fbff, 0x6fd0f4], shape: 5, solid: true, speed: [1.2, 3.2], up: 1, g: 9, size: [0.04, 0.09], life: [0.4, 0.8], alpha: 0.9, floor: y });
      this.sound("splash", e.x);
    } else if (e.kind === "spore") {
      fx.emit({ x: e.x, y: y + 0.3, z: e.z, n: 22, r: 0.5, color: [0xb5d83a, 0x8fae2e], shape: 2, solid: true, speed: [0.8, 2.6], up: 0.6, drag: 3, size: [0.25, 0.5], grow: 1.7, life: [0.6, 1.2], alpha: 0.6 });
      fx.emit({ x: e.x, y: y + 0.3, z: e.z, n: 14, color: 0xe6ff7a, speed: [1, 3.5], up: 1, g: 3, size: [0.05, 0.1], life: [0.4, 0.9] });
      this.sound("puff", e.x);
    } else {
      fx.bubble(e.x, y + 0.4, e.z, e.r * 1.2, 0xffe6a0, 0.7, 2);
      fx.ring(e.x, y, e.z, e.r * 1.5, 0xffd98a, 0.9);
      fx.emit({ x: e.x, y: y + 0.3, z: e.z, n: 60, color: [0xffffff, 0xffe090, 0xffa040], shape: 1, speed: [3, 9], up: 0.9, g: 7, drag: 1.4, size: [0.07, 0.15], life: [0.4, 1], bright: 2.2 });
      fx.emit({ x: e.x, y: y + 0.2, z: e.z, n: 22, r: 1.1, color: this.look.cliff[1], shape: 2, solid: true, speed: [1, 3], up: 0.6, drag: 2.5, size: [0.4, 0.8], grow: 1.7, life: [0.8, 1.6], alpha: 0.6 });
      fx.flash(e.x, y + 1.4, e.z, 0xffe6a0, 170, 0.55);
      fx.shake = 1.1;
      this.#wave(e.x, y, e.z);
      this.sound("starhit", e.x);
    }
  }
  #hit(e) {
    const { fx } = this;
    const y = this.#foeTop(e.f) - 0.3;
    const c = EL[e.element] ?? 0xffffff;
    if (e.element !== "wind") fx.emit({ x: e.x, y, z: e.z, n: e.dmg > 40 ? 9 : 4, color: [c, 0xffffff], shape: 1, speed: [1.4, 3.6], up: 0.9, g: 5, size: [0.04, 0.08], life: [0.15, 0.4], bright: 1.4 });
    if (this.settings.numbers && e.dmg >= 30) this.label({ text: Math.round(e.dmg), x: e.x + rand(-0.2, 0.2), y: y + 0.4, z: e.z, color: "#" + new THREE.Color(c).getHexString(), size: Math.min(1.5, 0.75 + e.dmg / 220) });
    if (e.element === "thorn" || e.element === "heavy") this.sound(e.f.armor ? "clank" : "hit", e.x);
  }
  #react(e) {
    const { fx } = this;
    const R = REACTIONS[e.id];
    const y = this.#foeTop(e.f);
    this.label({ text: R.name, x: e.x, y: y + 0.55, z: e.z, color: R.color, tag: e.id });
    const g = this.#groundAt(e.x, e.z);
    if (e.id === "freeze") {
      fx.bubble(e.x, y - 0.3, e.z, 0.8, 0xc4f0ff, 0.45, 2);
      fx.emit({ x: e.x, y: y - 0.3, z: e.z, n: 14, color: 0xe6f8ff, shape: 3, speed: [0.6, 2], size: [0.05, 0.1], life: [0.4, 0.9], spin: 4 });
      this.sound("freeze", e.x);
    } else if (e.id === "shatter") {
      fx.ring(e.x, g, e.z, 1.9, 0xffffff, 0.5);
      fx.emit({ x: e.x, y: y - 0.2, z: e.z, n: 30, color: [0xffffff, 0xa8e4ff], shape: 3, speed: [2, 6], up: 0.9, g: 8, size: [0.06, 0.14], life: [0.4, 0.9], spin: 9, bright: 1.4 });
      fx.flash(e.x, y, e.z, 0xc4f0ff, 40, 0.3);
      this.sound("shatter", e.x);
    } else if (e.id === "shock") {
      fx.bubble(e.x, y - 0.3, e.z, 1.1, 0x9fd0ff, 0.35, 1.8);
      fx.flash(e.x, y, e.z, 0xa8c8ff, 34, 0.25);
      this.sound("shock", e.x);
    } else if (e.id === "steam") {
      fx.emit({ x: e.x, y: y - 0.3, z: e.z, n: 12, r: 0.3, color: 0xffffff, shape: 2, solid: true, vy: 1.4, speed: [0.3, 1], size: [0.2, 0.42], grow: 2, life: [0.6, 1.3], alpha: 0.55 });
      this.sound("steam", e.x);
    } else if (e.id === "melt") {
      fx.emit({ x: e.x, y: y - 0.2, z: e.z, n: 14, color: [0xffb060, 0xbfefff], shape: 1, speed: [1.5, 4], up: 0.9, g: 5, size: [0.05, 0.1], life: [0.3, 0.6], bright: 1.8 });
      this.sound("steam", e.x);
    } else if (e.id === "spread") fx.ring(e.x, g, e.z, 2.4, 0xc9ffe6, 0.6, 0.08);
  }
  #die(e) {
    const { fx } = this;
    const f = e.f;
    const v = this.foeViews.get(f);
    if (!v) return;
    this.foeViews.delete(f);
    v.mode = "die";
    v.t = 0;
    v.f = f;
    this.leaving.push(v);
    const y = this.#foeTop(f) - 0.35;
    const big = f.boss ? 5 : f.size > 0.55 ? 1.8 : 1;
    fx.emit({ x: f.x, y, z: f.z, n: 12 * big, r: 0.2, color: [0x8a4526, 0xb8803a, 0x5b5f69], shape: 3, solid: true, speed: [1.6, 4.5], up: 1, g: 10, size: [0.05, 0.11 * Math.min(big, 2)], life: [0.6, 1.3], spin: 12, floor: this.#groundAt(f.x, f.z) });
    fx.emit({ x: f.x, y, z: f.z, n: 9 * big, color: [0xffb050, 0xff6a20], shape: 1, speed: [1.5, 5], up: 0.9, g: 6, size: [0.05, 0.1], life: [0.25, 0.6], bright: 2 });
    fx.emit({ x: f.x, y, z: f.z, n: 5 * big, r: 0.2, color: 0x3a3638, shape: 2, solid: true, vy: 0.7, speed: [0.2, 0.9], size: [0.2, 0.42], grow: 1.9, life: [0.6, 1.3], alpha: 0.55 });
    this.label({ text: "+" + e.reward, x: f.x, y: y + 0.6, z: f.z, color: "#ffe9a0", dew: true });
    if (f.boss) {
      for (let i = 0; i < 5; i++) setTimeout(() => {
        const x = f.x + rand(-1.2, 1.2);
        const z = f.z + rand(-1.2, 1.2);
        fx.bubble(x, y + rand(-0.4, 1), z, rand(1.2, 2.6), 0xffa04a, 0.6, 2);
        fx.emit({ x, y: y + 0.4, z, n: 30, color: [0xffe090, 0xff7a2a], speed: [2, 7], up: 0.9, g: 3, size: [0.12, 0.3], grow: 0.3, life: [0.3, 0.8], bright: 1.6 });
        fx.flash(x, y + 1, z, 0xffa04a, 120, 0.4);
        fx.shake = 1.5;
        this.sound("explode", x);
      }, i * 190);
      this.#wave(f.x, y, f.z);
    }
    this.sound(f.boss ? "bossdie" : f.size > 0.55 ? "breakbig" : "break", f.x);
  }

  // ---- per frame --------------------------------------------------------

  // dt: real seconds for camera and ambience; sdt: simulated seconds this frame.
  frame(dt, sdt) {
    const { world, terrain, fx } = this;
    this.time += dt;
    shared.uTime.value = this.time;
    this.#camera(dt);
    this.barN = 0;
    if (world) {
      const t = this.time;
      this.sky.stormTarget = world.zones.some((z) => z.kind === "rain") ? 0.7 : 0;
      this.sky.update(dt);
      terrain.update(dt, t);
      this.#wardens(dt, sdt, t);
      this.#foes(dt, sdt, t);
      this.#gone(dt);
      this.#shots();
      this.#zones(dt, sdt);
      this.#ambient(dt);
      if (this.ghost) {
        const { item, tile, ok, kind } = this.ghost;
        const hover = Math.sin(t * 4) * 0.05 + 0.12;
        item.root.position.set(tile.x, terrain.y[tile.i] + hover, tile.z);
        item.root.scale.setScalar(LV_SCALE[0]);
        item.root.rotation.y = 0.4;
        item.flash = 0.16 + Math.sin(t * 6) * 0.05;
        item.char = ok ? 0 : 0.75;
        wardenPose[kind](item.p, { t, a: 9, s: 0, dt, w: { heat: 0.2 } });
      }
    }
    for (const set of [this.wardenFlocks, this.foeFlocks, this.shotFlocks]) for (const k in set) set[k].flush();
    this.barG.instanceCount = this.barN;
    this.barMesh.visible = this.barN > 0 && !this.cam.cine;
    if (this.barN) this.barP.needsUpdate = this.barI.needsUpdate = true;
    fx.update(sdt > 0 ? Math.min(sdt, 0.05) : dt * 0.6);
    this.post.update(dt, shared.uNight.value, world?.lull > 0 ? 1 : 0);
    this.post.composer.render(dt);
  }
  #wardens(dt, sdt, t) {
    const { fx } = this;
    for (const [w, v] of this.wardenViews) {
      const { root, p } = v.item;
      v.act += sdt || dt * 0.4;
      v.born = Math.min(1, v.born + dt * 1.7);
      v.grow = Math.min(1, v.grow + dt * 1.5);
      const y = this.#wardenY(w);
      const pop = v.born < 1 ? 1 - Math.pow(2, -9 * v.born) * Math.cos(v.born * 11) : 1;
      const g = v.grow < 1 ? 1 + Math.sin(v.grow * Math.PI) * 0.22 : 1;
      root.position.set(w.x, y, w.z);
      root.scale.setScalar(LV_SCALE[w.level - 1] * Math.max(0.01, pop) * g);
      if (w.kind !== "dew" && (v.act < 4 || w.firing)) v.aim = Math.PI / 2 - w.aim;
      const goal = v.aim ?? 0.35 + Math.sin(t * 0.3 + v.s) * 0.3;
      let d = goal - v.yaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      v.yaw += d * Math.min(1, dt * 11);
      root.rotation.set(0, v.yaw, 0);
      const stunned = w.stun > 0;
      wardenPose[w.kind](p, { t: stunned ? 0 : t, a: v.act, s: v.s, dt: stunned ? 0 : dt, w });
      if (stunned) root.rotation.z = Math.sin(t * 18) * 0.04;
      blinkFace(p, t, v.s, w.kind === "dew" || stunned);
      v.hurt = Math.max(0, (v.hurt || 0) - dt * 4);
      v.item.flash = v.hurt * 0.8 + (v.grow < 1 ? (1 - v.grow) * 0.9 : 0);
      v.item.char = Math.max(0, 0.55 - (w.hp / w.maxHp) * 1.2) + (stunned ? 0.4 : 0);
      if (stunned && Math.random() < dt * 7) fx.emit({ x: w.x, y: y + 1.5, z: w.z, r: 0.35, color: 0xcab8ff, shape: 4, speed: [0.1, 0.3], size: [0.06, 0.12], life: [0.4, 0.7] });
      const ratio = w.hp / w.maxHp;
      v.bar = Math.max(ratio, v.bar - dt * 0.5);
      if (ratio < 0.995 || this.selected === w) this.#bar(w.x, y + this.wardenFlocks[w.kind].model.h * LV_SCALE[w.level - 1] + 0.22, w.z, 0.42, ratio, 0, v.bar);
      if (w.kind === "cinder" && w.firing && sdt > 0) this.#flames(w, y, sdt);
      if (w.kind === "dawn") this.#beams(w, v);
      if (w.kind === "volt" && !stunned && Math.random() < dt * 3.5) {
        const o = p.orb.getWorldPosition(new V());
        fx.bolt(o, o.clone().add(new V(rand(-0.35, 0.35), rand(-0.3, 0.3), rand(-0.35, 0.35))), 0xc89bff, 0.012, 0.12, 0);
      }
    }
  }
  #flames(w, y, sdt) {
    const n = Math.ceil(sdt * 110 * this.fx.scale);
    const reach = w.s.range;
    for (let i = 0; i < n; i++) {
      const a = w.aim + rand(-0.42, 0.42);
      const s = reach * rand(1.5, 2.3);
      this.fx.emit({ x: w.x + Math.cos(w.aim) * 0.55, y: y + 0.95, z: w.z + Math.sin(w.aim) * 0.55, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: rand(-1.1, 0.2), g: -0.9, drag: 1.7,
        color: [0xffd060, 0xff8a2a, 0xff4a14][i % 3], size: [0.1, 0.22], grow: 2.6, life: [0.34, 0.6], alpha: 0.55, bright: 1.5 });
    }
    if (Math.random() < sdt * 9) this.fx.flash(w.x + Math.cos(w.aim) * 1.6, y + 1, w.z + Math.sin(w.aim) * 1.6, 0xff8a3a, 16, 0.25);
  }
  #beams(w, v) {
    v.beams ||= [];
    const from = v.item.p.prism.getWorldPosition(new V());
    from.y += 0.34;
    const n = w.beams.length;
    while (v.beams.length < n) v.beams.push(this.fx.beam(0xffdf90, 0.05));
    v.beams.forEach((b, i) => {
      const f = i < n && this.world.foes.find((o) => o.id === w.beams[i]);
      if (!f) return b.hide();
      const to = new V(f.x, this.#foeTop(f) - 0.3, f.z);
      b.set(from, to, 0.6 + w.heat * 1.7, 0.5 + w.heat * 0.4);
      if (Math.random() < 0.3 + w.heat * 0.4) this.fx.emit({ x: to.x, y: to.y, z: to.z, n: 2, color: [0xfff4c0, 0xffb040], shape: 1, speed: [1, 3 + w.heat * 3], up: 0.9, g: 4, size: [0.04, 0.09], life: [0.2, 0.5], bright: 2 });
    });
  }
  #foes(dt, sdt, t) {
    const { fx, terrain, world } = this;
    for (const [f, v] of this.foeViews) {
      const { root, p } = v.item;
      const tile = world.tileAt(f.x, f.z) || world.tiles[f.tile];
      const ground = f.fly ? Math.max(0, terrain.y[tile.i]) : terrain.ground(tile.i);
      v.y += (ground - v.y) * Math.min(1, dt * (f.fly ? 2.5 : f.type === "springer" ? 7 : 11));
      f.y = v.y;
      v.born = Math.min(1, v.born + dt * 2.2);
      const moved = Math.hypot(f.x - v.px, f.z - v.pz);
      v.px = f.x;
      v.pz = f.z;
      if (f.moving) v.walk += moved / (f.boss ? 1 : f.size / 0.5);
      let dy = Math.PI / 2 - f.dir - v.yaw;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      v.yaw += dy * Math.min(1, dt * (f.boss ? 3 : 9));
      const scale = FOE_SCALE[f.type] * (f.elite ? 1.28 : 1) * (0.2 + 0.8 * v.born);
      root.position.set(f.x, v.y, f.z);
      root.rotation.set(0, v.yaw, 0);
      root.scale.setScalar(scale);
      v.hit = Math.max(0, v.hit - sdt * 5);
      v.cast = Math.max(0, v.cast - sdt * (f.boss ? 1.1 : 1.4));
      const frozen = f.frozen > 0;
      if (!frozen) foePose[f.type](p, { walk: v.walk, t, dt: sdt, hit: v.hit, cast: v.cast, attacking: f.attacking, seed: v.s, rage: f.phase > 0, immune: f.immune > 0 });
      if (f.stun > 0 && !frozen) root.rotation.z = Math.sin(t * 30) * 0.06;
      f.flash = Math.max(0, (f.flash || 0) - dt * 7);
      v.item.flash = f.flash * 0.55;
      v.item.frost += ((frozen ? 1 : f.chill > 0 ? 0.42 : 0) - v.item.frost) * Math.min(1, dt * 10);
      v.item.char += ((f.immune > 0 ? 0.8 : f.burn > 0 ? 0.25 : 0) - v.item.char) * Math.min(1, dt * 6);
      const top = v.y + this.foeFlocks[f.type].model.h * scale + (f.type === "moth" ? 0.9 : 0);
      if (sdt > 0) {
        const mid = v.y + (top - v.y) * 0.5;
        const pr = sdt * fx.scale;
        if (f.burn > 0 && Math.random() < pr * 22) fx.emit({ x: f.x, y: mid - 0.1, z: f.z, r: f.size * 0.7, color: [0xffc050, 0xff6a1e], vy: 1.4, size: [0.09, 0.2], grow: 0.3, life: [0.3, 0.6], bright: 1.4 });
        if (f.wet > 0 && Math.random() < pr * 9) fx.emit({ x: f.x, y: mid, z: f.z, r: f.size * 0.7, color: 0x8fdcff, shape: 5, solid: true, g: 6, size: [0.025, 0.05], life: [0.3, 0.6] });
        if (f.spore > 0 && Math.random() < pr * 10) fx.emit({ x: f.x, y: mid, z: f.z, r: f.size * 0.7, color: 0xc6ea4a, vy: 0.7, speed: [0.1, 0.3], size: [0.05, 0.1], life: [0.5, 0.9] });
        if (f.guard > 0 && Math.random() < pr * 5) fx.emit({ x: f.x, y: mid, z: f.z, r: f.size, color: 0x7fc8ff, shape: 4, size: [0.1, 0.2], life: [0.3, 0.6] });
        if (f.boss && f.type === "dredger" && Math.random() < pr * 12) fx.emit({ x: f.x + rand(-0.5, 0.5), y: top - 0.2, z: f.z - 0.2, color: 0x2e2a2c, shape: 2, solid: true, vy: 1.3, speed: [0.1, 0.4], size: [0.2, 0.36], grow: 2.4, life: [0.9, 1.7], alpha: 0.6 });
        if (f.haste > 0 && Math.random() < pr * 8) fx.emit({ x: f.x, y: mid, z: f.z, r: 0.3, color: 0x9fffe0, shape: 1, vx: -Math.cos(f.dir) * 2, vz: -Math.sin(f.dir) * 2, size: [0.04, 0.08], life: [0.2, 0.4] });
      }
      const ratio = f.hp / f.maxHp;
      v.bar = Math.max(ratio, v.bar - dt * 0.6);
      if (!f.boss && (ratio < 1 || f.elite)) this.#bar(f.x, top + 0.18, f.z, f.elite ? 0.5 : Math.max(0.3, f.size * 0.75), ratio, f.elite ? 2 : 1, v.bar);
    }
  }
  #gone(dt) {
    this.leaving = this.leaving.filter((v) => {
      v.t += dt;
      const { root } = v.item;
      const life = v.mode === "die" ? (v.f.boss ? 1.6 : 0.55) : 0.5;
      const k = Math.min(1, v.t / life);
      if (v.mode === "die") {
        root.rotation.x += dt * (v.f.boss ? 0.25 : 2.6);
        root.position.y += (v.f.fly ? -2.6 : 0.5 - k * 2) * dt;
        v.item.fade = k * 1.05;
        v.item.char = 0.5;
        v.item.flash = Math.max(0, 0.7 - k * 2);
      } else if (v.mode === "leak") root.scale.multiplyScalar(1 - dt * 6);
      else {
        root.scale.setScalar(Math.max(0.01, 1 - k * k));
        root.rotation.y += dt * 9;
        if (v.mode === "fall") v.item.char = 0.7;
      }
      if (k < 1) return true;
      v.flock.remove(v.item);
      return false;
    });
  }
  #shots() {
    const live = new Set();
    for (const s of this.world.shots) {
      if (s.t < 0) continue;
      live.add(s);
      let v = this.shotViews.get(s);
      if (!v) {
        const flock = this.shotFlocks[s.kind];
        v = { flock, item: flock.add(), last: null };
        this.shotViews.set(s, v);
      }
      const k = Math.min(1, s.t / s.T);
      const { root } = v.item;
      const ty = s.target && !s.target.dead ? this.#foeTop(s.target) - 0.35 : this.#groundAt(s.tx, s.tz) + 0.2;
      let x, y, z;
      if (s.kind === "star") {
        x = s.tx - (1 - k) * 7;
        z = s.tz - (1 - k) * 5;
        y = this.#groundAt(s.tx, s.tz) + (1 - k * k) * 17;
        root.rotation.set(this.time * 6, this.time * 4, 0);
        this.fx.emit({ x, y, z, n: 5, r: 0.25, color: [0xffffff, 0xffe090, 0xffa84a], speed: [0.2, 1], size: [0.16, 0.38], grow: 0.2, life: [0.35, 0.8], bright: 1.6 });
      } else {
        const y0 = (this.terrain.y[s.src.tile] || 0) + (s.kind === "spore" ? 1.3 : s.kind === "shard" ? 1 : 0.72);
        const arc = { thorn: 0.15, shard: 1.1, water: 1.3, spore: 4.6 }[s.kind];
        x = s.sx + (s.tx - s.sx) * k;
        z = s.sz + (s.tz - s.sz) * k;
        y = y0 + (ty - y0) * k + Math.sin(k * Math.PI) * arc;
        const last = v.last;
        if (last && Math.hypot(x - last.x, y - last.y, z - last.z) > 1e-4) root.lookAt(x * 2 - last.x, y * 2 - last.y, z * 2 - last.z);
        else root.rotation.y = Math.PI / 2 - Math.atan2(s.tz - s.sz, s.tx - s.sx);
        const trail = { thorn: 0xd6f58a, shard: 0xbfefff, water: 0x8fe4ff, spore: 0xc6ea4a }[s.kind];
        if (Math.random() < 0.75) this.fx.emit({ x, y, z, color: trail, speed: [0, 0.25], size: s.kind === "spore" ? [0.1, 0.2] : [0.05, 0.1], grow: 0.2, life: [0.18, 0.4], alpha: 0.7 });
      }
      root.position.set(x, y, z);
      v.last = { x, y, z };
    }
    for (const [s, v] of this.shotViews) if (!live.has(s)) { v.flock.remove(v.item); this.shotViews.delete(s); }
  }
  #zones(dt, sdt) {
    const live = new Set();
    for (const z of this.world.zones) {
      live.add(z);
      let v = this.zoneViews.get(z);
      const y = this.#groundAt(z.x, z.z);
      if (!v) {
        v = { patch: z.kind === "rain" ? this.#soak(z) : this.fx.patch(z.kind, z.x, y, z.z, z.r), a: 0 };
        this.zoneViews.set(z, v);
      }
      v.a += ((z.t < 0.5 ? z.t * 2 : 1) - v.a) * Math.min(1, dt * 6);
      v.patch.set(v.a);
      if (sdt <= 0) continue;
      const pr = sdt * this.fx.scale;
      if (z.kind === "rain") {
        this.fx.emit({ x: z.x, y: 6.5, z: z.z, n: Math.ceil(pr * 170), r: z.r, h: 1, color: 0xbfe6ff, shape: 1, vy: -15, drag: 0, size: [0.05, 0.075], life: [0.4, 0.46], alpha: 0.65, ease: 0.2 });
        if (Math.random() < pr * 12) this.fx.emit({ x: z.x, y: 6.6, z: z.z, r: z.r * 0.9, color: [0x6a7894, 0x8a98b4], shape: 2, solid: true, speed: [0.1, 0.4], size: [0.8, 1.5], life: [1, 1.8], alpha: 0.5, spin: 0.4 });
      } else if (z.kind === "cloud" && Math.random() < pr * 16) this.fx.emit({ x: z.x, y: y + 0.15, z: z.z, r: z.r * 0.8, color: [0xa8cc3a, 0xc6ea5a], shape: 2, solid: true, vy: 0.35, speed: [0.05, 0.3], size: [0.3, 0.6], grow: 1.5, life: [0.8, 1.5], alpha: 0.34, spin: 0.7 });
      else if (z.kind === "lava" && Math.random() < pr * 18) this.fx.emit({ x: z.x, y: y + 0.1, z: z.z, r: z.r * 0.8, color: [0xffb040, 0xff5a1a], vy: 1.2, size: [0.07, 0.16], grow: 0.2, life: [0.4, 0.9], bright: 1.5 });
    }
    for (const [z, v] of this.zoneViews) if (!live.has(z)) { v.patch.free(); this.zoneViews.delete(z); }
  }
  // Rain is painted by the terrain shader so it follows the relief.
  #soak(z) {
    const u = this.terrain.u.uRain.value;
    u.set(z.x, z.z, z.r, 0);
    return { set: (a) => (u.w = a), free: () => (u.w = 0) };
  }
  #ambient(dt) {
    const night = shared.uNight.value;
    const { fx, world, terrain } = this;
    const tile = world.tiles[Math.floor(Math.random() * world.tiles.length)];
    if (Math.random() < dt * (3 + night * 16) * fx.scale)
      fx.emit({ x: tile.x, y: terrain.y[tile.i] + rand(0.2, 1.4), z: tile.z, r: 1, color: night > 0.5 ? [this.look.heart[1], this.look.flower[1]] : 0xffffff, vy: 0.15, speed: [0.05, 0.35], g: -0.03, drag: 0.2, size: night > 0.5 ? [0.04, 0.085] : [0.03, 0.05], life: [2.5, 5], alpha: night > 0.5 ? 1 : 0.5, bright: 1 + night });
    if (Math.random() < dt * 5 * fx.scale) {
      const H = world.heartTile;
      fx.emit({ x: H.x, y: 3.2, z: H.z, r: 1.5, h: 0.8, color: [this.look.heart[1], this.look.heart[0]], shape: 3, solid: true, vx: 0.4, speed: [0.05, 0.3], g: 0.22, drag: 0.3, size: [0.06, 0.1], life: [3, 5], spin: 2, alpha: 0.9 });
    }
    if (world.phase === "night" && Math.random() < dt * 9 * fx.scale) {
      const g = world.tiles[world.island.gates[Math.floor(Math.random() * world.island.gates.length)]];
      fx.emit({ x: g.x, y: terrain.y[g.i] + 0.9, z: g.z, r: 0.8, h: 0.4, color: 0xff6a2a, vy: 0.7, speed: [0.1, 0.5], size: [0.04, 0.09], life: [0.7, 1.5], bright: 1.6 });
    }
  }
}
