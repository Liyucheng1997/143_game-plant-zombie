import * as THREE from "three";
import { flatTexture } from "./art/rig.js";

// Visual effects that carry no game rules: particles, flashes, debris,
// floating text, lightning ribbons, screen shake and ambient weather.

const vertexShader = /* glsl */ `
  attribute float size;
  attribute vec4 tint;
  attribute float spin;
  uniform float uScale;
  varying vec4 vTint;
  varying float vSpin;
  void main() {
    vTint = tint;
    vSpin = spin;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = size * uScale;
  }
`;
const fragmentShader = /* glsl */ `
  uniform sampler2D map;
  varying vec4 vTint;
  varying float vSpin;
  void main() {
    vec2 p = gl_PointCoord - 0.5;
    float c = cos(vSpin), s = sin(vSpin);
    p = mat2(c, -s, s, c) * p * 1.414 + 0.5;
    if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0) discard;
    vec4 t = texture2D(map, vec2(p.x, 1.0 - p.y));
    gl_FragColor = t * vTint;
    if (gl_FragColor.a < 0.004) discard;
  }
`;

const rand = (range) => (Array.isArray(range) ? range[0] + Math.random() * (range[1] - range[0]) : range ?? 0);
const color = new THREE.Color();

class ParticleSystem {
  constructor(texture, additive, capacity, scaleUniform) {
    this.capacity = capacity;
    this.count = 0;
    this.p = [];
    const geometry = new THREE.BufferGeometry();
    this.position = new THREE.BufferAttribute(new Float32Array(capacity * 3), 3);
    this.size = new THREE.BufferAttribute(new Float32Array(capacity), 1);
    this.tint = new THREE.BufferAttribute(new Float32Array(capacity * 4), 4);
    this.spin = new THREE.BufferAttribute(new Float32Array(capacity), 1);
    for (const attr of [this.position, this.size, this.tint, this.spin]) attr.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("position", this.position);
    geometry.setAttribute("size", this.size);
    geometry.setAttribute("tint", this.tint);
    geometry.setAttribute("spin", this.spin);
    geometry.setDrawRange(0, 0);
    const material = new THREE.ShaderMaterial({
      uniforms: { map: { value: texture }, uScale: scaleUniform },
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(geometry, material);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 12 : 11;
  }
  add(particle) {
    if (this.p.length >= this.capacity) this.p.shift();
    this.p.push(particle);
  }
  update(dt) {
    const alive = [];
    for (const q of this.p) {
      q.age += dt;
      if (q.age >= q.life) continue;
      q.vy -= q.gravity * dt;
      const drag = Math.exp(-q.drag * dt);
      q.vx *= drag;
      q.vy *= drag;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.rot += q.vrot * dt;
      if (q.floor != null && q.y < q.floor) {
        q.y = q.floor;
        q.vy = Math.abs(q.vy) * 0.35;
        q.vx *= 0.6;
        q.vrot *= 0.5;
      }
      alive.push(q);
    }
    this.p = alive;
    alive.forEach((q, i) => {
      const t = q.age / q.life;
      const fadeIn = q.fadeIn ? Math.min(1, q.age / q.fadeIn) : 1;
      const fadeOut = t > q.fadeAt ? 1 - (t - q.fadeAt) / (1 - q.fadeAt) : 1;
      const flicker = q.flicker ? 0.55 + 0.45 * Math.sin(q.age * q.flicker + q.phase) : 1;
      this.position.setXYZ(i, q.x, q.y, q.z);
      this.size.setX(i, q.size * (1 + (q.grow - 1) * t));
      this.tint.setXYZW(i, q.r, q.g, q.b, q.alpha * fadeIn * fadeOut * flicker);
      this.spin.setX(i, q.rot);
    });
    this.points.geometry.setDrawRange(0, alive.length);
    for (const attr of [this.position, this.size, this.tint, this.spin]) attr.needsUpdate = true;
  }
  clear() {
    this.p = [];
    this.points.geometry.setDrawRange(0, 0);
  }
}

function textCanvas(text, fill, opts = {}) {
  const size = opts.size ?? 44;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const font = `900 ${size}px "ZCOOL KuaiLe", "Microsoft YaHei", system-ui, sans-serif`;
  ctx.font = font;
  const width = Math.ceil(ctx.measureText(text).width + size * 0.7);
  canvas.width = width;
  canvas.height = Math.ceil(size * 1.6);
  ctx.font = font;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = size * 0.24;
  ctx.strokeStyle = opts.stroke ?? "rgba(45,26,6,0.95)";
  ctx.strokeText(text, width / 2, canvas.height / 2);
  const g = ctx.createLinearGradient(0, canvas.height * 0.25, 0, canvas.height * 0.75);
  g.addColorStop(0, "#ffffff");
  g.addColorStop(0.45, fill);
  g.addColorStop(1, fill);
  ctx.fillStyle = g;
  ctx.fillText(text, width / 2, canvas.height / 2);
  return canvas;
}

export class Effects {
  constructor(group, camera) {
    this.group = group;
    this.camera = camera;
    this.scale = { value: 100 };
    this.systems = new Map();
    this.items = [];
    this.trauma = 0;
    this.time = 0;
    this.weather = null;
    this.weatherTimer = 0;
    this.onFlash = null;
  }

  setPixelsPerUnit(value) {
    this.scale.value = value;
  }

  #system(name, additive) {
    const key = name + (additive ? "+" : "");
    if (!this.systems.has(key)) {
      const system = new ParticleSystem(flatTexture(name), additive, name === "drop" ? 260 : 700, this.scale);
      this.systems.set(key, system);
      this.group.add(system.points);
    }
    return this.systems.get(key);
  }

  emit(texture, o) {
    const system = this.#system(texture, o.additive);
    const colors = Array.isArray(o.color) ? o.color : [o.color ?? 0xffffff];
    for (let i = 0; i < (o.count ?? 1); i++) {
      const angle = rand(o.angle ?? [0, Math.PI * 2]);
      const speed = rand(o.speed ?? 0);
      color.set(colors[Math.floor(Math.random() * colors.length)]);
      system.add({
        x: o.x + rand(o.spreadX ?? 0) * (Math.random() * 2 - 1),
        y: o.y + rand(o.spreadY ?? 0) * (Math.random() * 2 - 1),
        z: o.z ?? 1.6,
        vx: Math.cos(angle) * speed + (o.vx ?? 0),
        vy: Math.sin(angle) * speed + (o.vy ?? 0),
        age: 0,
        life: rand(o.life ?? 0.6),
        size: rand(o.size ?? 0.15),
        grow: o.grow ?? 1,
        r: color.r,
        g: color.g,
        b: color.b,
        alpha: o.alpha ?? 1,
        fadeAt: o.fadeAt ?? 0.5,
        fadeIn: o.fadeIn ?? 0,
        gravity: o.gravity ?? 0,
        drag: o.drag ?? 0,
        rot: rand(o.rot ?? [0, Math.PI * 2]),
        vrot: rand(o.spin ?? 0),
        floor: o.floor ?? null,
        flicker: o.flicker ?? 0,
        phase: Math.random() * 6.28,
      });
    }
  }

  // Generic tweened mesh effect; `step(t, mesh)` gets normalised time.
  add(mesh, life, step, order = 8) {
    mesh.renderOrder = order;
    this.group.add(mesh);
    this.items.push({ mesh, life, age: 0, step });
    return mesh;
  }

  sprite(texture, size, hex, additive = true) {
    return new THREE.Mesh(
      new THREE.PlaneGeometry(size, size),
      new THREE.MeshBasicMaterial({
        map: flatTexture(texture),
        color: hex,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      }),
    );
  }

  flash(x, y, hex, size = 1.2, life = 0.25) {
    const mesh = this.sprite("glow", size, hex);
    mesh.position.set(x, y, 1.7);
    this.add(mesh, life, (t, m) => {
      m.scale.setScalar(0.6 + t * 0.8);
      m.material.opacity = (1 - t) ** 1.5;
    });
  }

  shockwave(x, y, hex, size = 2.4, life = 0.45) {
    const mesh = this.sprite("ring", 1, hex);
    mesh.position.set(x, y, 1.65);
    mesh.scale.set(0.1, 0.06, 1);
    this.add(mesh, life, (t, m) => {
      const s = 0.1 + (1 - (1 - t) ** 3) * size;
      m.scale.set(s, s * 0.62, 1);
      m.material.opacity = (1 - t) ** 1.2;
    });
  }

  text(label, x, y, fill = "#ffe071", opts = {}) {
    const canvas = textCanvas(label, fill, opts);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.userData.owned = true;
    const height = opts.height ?? 0.34;
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry((height * canvas.width) / canvas.height, height),
      new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, depthTest: false }),
    );
    mesh.position.set(x, y, 2.5);
    const rise = opts.rise ?? 0.45;
    this.add(mesh, opts.life ?? 1.0, (t, m) => {
      const pop = t < 0.15 ? 0.6 + (t / 0.15) * 0.55 : t < 0.25 ? 1.15 - ((t - 0.15) / 0.1) * 0.15 : 1;
      m.scale.setScalar(pop);
      m.position.y = y + rise * (1 - (1 - t) ** 2);
      m.material.opacity = t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1;
    }, 20);
  }

  bolt(x1, y1, x2, y2, hex = 0xc9a8ff) {
    const build = () => {
      const points = [];
      const segments = 9;
      const nx = -(y2 - y1);
      const ny = x2 - x1;
      const len = Math.hypot(nx, ny) || 1;
      for (let i = 0; i <= segments; i++) {
        const t = i / segments;
        const jitter = i === 0 || i === segments ? 0 : (Math.random() - 0.5) * 0.32;
        const arch = Math.sin(t * Math.PI) * 0.22;
        points.push([x1 + (x2 - x1) * t + (nx / len) * jitter, y1 + (y2 - y1) * t + (ny / len) * jitter + arch]);
      }
      return points;
    };
    const ribbon = (width) => {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(20 * 3), 3));
      const uv = [];
      for (let i = 0; i < 10; i++) uv.push(0.5, 0, 0.5, 1);
      geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      const index = [];
      for (let i = 0; i < 9; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      geometry.setIndex(index);
      geometry.userData.width = width;
      return geometry;
    };
    const fill = (geometry, points) => {
      const pos = geometry.attributes.position;
      const w = geometry.userData.width;
      points.forEach(([x, y], i) => {
        const [ax, ay] = points[Math.max(0, i - 1)];
        const [bx, by] = points[Math.min(points.length - 1, i + 1)];
        const dx = bx - ax;
        const dy = by - ay;
        const l = Math.hypot(dx, dy) || 1;
        pos.setXYZ(i * 2, x - (dy / l) * w, y + (dx / l) * w, 0);
        pos.setXYZ(i * 2 + 1, x + (dy / l) * w, y - (dx / l) * w, 0);
      });
      pos.needsUpdate = true;
    };
    const layer = (width, hexColor, opacity) =>
      new THREE.Mesh(
        ribbon(width),
        new THREE.MeshBasicMaterial({ map: flatTexture("soft"), color: hexColor, transparent: true, opacity, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }),
      );
    const group = new THREE.Group();
    const glow = layer(0.13, hex, 0.9);
    const core = layer(0.035, 0xffffff, 1);
    group.add(glow, core);
    group.position.z = 1.75;
    let points = build();
    fill(glow.geometry, points);
    fill(core.geometry, points);
    let timer = 0;
    this.add(group, 0.32, (t) => {
      timer += 1;
      if (timer % 3 === 0) {
        points = build();
        fill(glow.geometry, points);
        fill(core.geometry, points);
      }
      glow.material.opacity = 0.9 * (1 - t);
      core.material.opacity = 1 - t * t;
    }, 13);
    this.emit("spark", { x: x2, y: y2, count: 6, speed: [0.8, 2], life: [0.15, 0.35], size: [0.12, 0.22], color: [hex, 0xffffff], additive: true, drag: 3 });
  }

  // Detach a rig node (arm, head, armour) and let it tumble to the ground.
  debris(node, { vx = 0.6, vy = 1.6, spin = 4, floor, life = 1.4 } = {}) {
    if (!node.parent) return;
    this.group.attach(node);
    const start = node.position.y;
    const ground = floor ?? start - 0.5;
    const state = { vx, vy, spin };
    node.traverse((child) => {
      if (child.isMesh) child.renderOrder = 6;
    });
    this.items.push({
      mesh: node,
      life,
      age: 0,
      step: (t, m, dt) => {
        state.vy -= 6.5 * dt;
        m.position.x += state.vx * dt;
        m.position.y += state.vy * dt;
        m.rotation.z += state.spin * dt;
        if (m.position.y < ground) {
          m.position.y = ground;
          state.vy = Math.abs(state.vy) * 0.3;
          state.vx *= 0.5;
          state.spin *= 0.4;
        }
        const opacity = t > 0.65 ? 1 - (t - 0.65) / 0.35 : 1;
        m.traverse((child) => {
          if (child.isMesh) child.material.opacity = opacity;
        });
      },
    });
  }

  // A zombie that has been removed from the rules keeps falling here.
  corpse(mesh, rig, kind = "fall") {
    this.group.attach(mesh);
    const burnt = kind === "burn";
    if (burnt) rig.setColor(new THREE.Color(0x2a2420));
    this.items.push({
      mesh,
      life: burnt ? 1.0 : 1.35,
      age: 0,
      step: (t) => {
        if (burnt) {
          rig.root.scale.y = rig.root.userData.baseScale * (1 - t * 0.55);
          rig.setOpacity(1 - t);
        } else {
          const fall = Math.min(1, t / 0.42);
          rig.root.rotation.z = -1.42 * fall * fall;
          rig.setOpacity(t > 0.6 ? 1 - (t - 0.6) / 0.4 : 1);
        }
      },
    });
  }

  shake(amount) {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  setWeather(kind, bounds) {
    this.weather = kind;
    this.bounds = bounds;
    this.weatherTimer = 0;
    this.stormTimer = 6 + Math.random() * 6;
  }

  #weather(dt) {
    const b = this.bounds;
    if (!this.weather || !b) return;
    this.weatherTimer -= dt;
    const kind = this.weather;
    const spawn = { pollen: 0.18, petals: 0.35, leaves: 0.28, rain: 0.007, fireflies: 0.22 }[kind];
    while (spawn && this.weatherTimer <= 0) {
      this.weatherTimer += spawn;
      const x = b.left + Math.random() * (b.right - b.left);
      const y = b.bottom + Math.random() * (b.top - b.bottom);
      if (kind === "pollen")
        this.emit("soft", { x, y, z: 3, vx: 0.08, vy: 0.06, life: [5, 8], size: [0.05, 0.1], color: [0xfff3b0, 0xffffff], alpha: 0.7, fadeIn: 1.2, fadeAt: 0.7, additive: true, flicker: 2 });
      else if (kind === "petals")
        this.emit("leaf", { x: b.right + 0.3, y, z: 3, vx: -0.7, vy: -0.12, speed: 0.2, life: [9, 12], size: [0.1, 0.14], color: [0xffc2d6, 0xffe3ec, 0xfff0a8], alpha: 0.9, spin: [-2, 2], fadeIn: 0.5, fadeAt: 0.85 });
      else if (kind === "leaves")
        this.emit("leaf", { x: b.right + 0.3, y, z: 3, vx: -1.6, vy: -0.3, speed: 0.3, life: [6, 8], size: [0.12, 0.2], color: [0x8bbf3e, 0xc4a43a, 0xd27f2c], alpha: 0.9, spin: [-4, 4], fadeAt: 0.9 });
      else if (kind === "rain")
        this.emit("drop", { x: x + 1.5, y: b.top + 0.5, z: 3, vx: -2.4, vy: -13, life: [0.45, 0.7], size: [0.5, 0.75], rot: 0.18, color: 0xd6e4ff, alpha: 0.7, fadeAt: 0.85 });
      else if (kind === "fireflies")
        this.emit("soft", { x, y: y * 0.8, z: 3, speed: [0.05, 0.2], life: [4, 7], size: [0.08, 0.14], color: [0xd8ff7a, 0xfff38a], alpha: 0.9, fadeIn: 1, fadeAt: 0.7, additive: true, flicker: 5 });
    }
    if (kind === "rain" && Math.random() < dt * 14) {
      const x = b.left + Math.random() * (b.right - b.left);
      const y = b.bottom + Math.random() * (b.top - b.bottom) * 0.85;
      this.emit("ring", { x, y, z: 0.01, life: 0.35, size: 0.12, grow: 2.2, rot: 0, color: 0xd6e6ff, alpha: 0.5, fadeAt: 0.2 });
    }
    if (kind === "rain") {
      this.stormTimer -= dt;
      if (this.stormTimer <= 0) {
        this.stormTimer = 7 + Math.random() * 9;
        this.onFlash?.();
      }
    }
  }

  update(dt) {
    this.time += dt;
    this.#weather(dt);
    for (const system of this.systems.values()) system.update(dt);
    const alive = [];
    for (const item of this.items) {
      item.age += dt;
      const t = Math.min(1, item.age / item.life);
      item.step(t, item.mesh, dt);
      if (item.age >= item.life) this.#dispose(item.mesh);
      else alive.push(item);
    }
    this.items = alive;
    this.trauma = Math.max(0, this.trauma - dt * 1.6);
  }

  // Camera offset for the current trauma level.
  shakeOffset() {
    const power = this.trauma * this.trauma * 0.22;
    const t = this.time * 38;
    return [Math.sin(t * 1.3) * power, Math.cos(t * 1.7 + 1) * power];
  }

  #dispose(mesh) {
    mesh.removeFromParent();
    mesh.traverse((child) => {
      child.geometry?.dispose();
      if (child.material) {
        if (child.material.map?.userData.owned) child.material.map.dispose();
        child.material.dispose();
      }
    });
  }

  clear() {
    for (const item of this.items) this.#dispose(item.mesh);
    this.items = [];
    for (const system of this.systems.values()) system.clear();
    this.trauma = 0;
  }
}
