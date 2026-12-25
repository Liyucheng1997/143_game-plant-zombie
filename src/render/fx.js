import * as THREE from "three";
import { NOISE } from "./atmosphere.js";
import { shared } from "./rig.js";

const rand = (a, b) => a + Math.random() * (b - a);
const C = new THREE.Color();

// Camera-facing sprites simulated on the CPU, drawn in one call per blend mode.
// shape: 0 soft glow, 1 spark (stretched along velocity), 2 smoke, 3 leaf, 4 ring, 5 drop
class Sprites {
  constructor(scene, cap, additive) {
    this.cap = cap;
    this.list = [];
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const at = (name, n) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    };
    this.pos = at("aP", 4);
    this.vel = at("aV", 4);
    this.col = at("aC", 4);
    this.g = g;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { uTime: shared.uTime },
      vertexShader: `attribute vec4 aP, aV, aC; varying vec2 vU; varying vec4 vC; varying float vS;
        void main(){ vU = position.xy; vC = aC; vS = aV.w; vec4 v = viewMatrix * vec4(aP.xyz, 1.); vec2 p = position.xy * aP.w;
          if (vS > .5 && vS < 1.5) { vec3 d = mat3(viewMatrix) * aV.xyz; float l = length(d.xy); vec2 n = l > .001 ? d.xy / l : vec2(0.,1.); p = n * position.y * aP.w * (1. + min(l * .35, 5.)) + vec2(-n.y, n.x) * position.x * aP.w * .32; }
          else { float a = aV.x; p = mat2(cos(a), -sin(a), sin(a), cos(a)) * p; }
          v.xy += p; gl_Position = projectionMatrix * v; }`,
      fragmentShader: `varying vec2 vU; varying vec4 vC; varying float vS; uniform float uTime; ${NOISE}
        void main(){ float r = length(vU); float a;
          if (vS < .5) a = pow(max(1. - r, 0.), 1.8); else if (vS < 1.5) a = pow(max(1. - r, 0.), 1.1) * 1.4;
          else if (vS < 2.5) { float n = fbm(vU * 1.6 + vC.r * 9.); a = smoothstep(1., .25, r + (n - .45) * .9) * .75; }
          else if (vS < 3.5) { vec2 q = vU; float w = (1. - q.y * q.y) * .5; a = smoothstep(w, w - .08, abs(q.x)); }
          else if (vS < 4.5) a = smoothstep(.14, 0., abs(r - .84)); else a = smoothstep(.8, .5, r) * .8;
          if (a * vC.a < .004) discard; gl_FragColor = vec4(vC.rgb, a * vC.a); }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = additive ? 12 : 11;
    scene.add(this.mesh);
  }
  add(p) {
    if (this.list.length >= this.cap) this.list.shift();
    this.list.push(p);
  }
  update(dt) {
    const list = this.list;
    let n = 0;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      p.t += dt;
      if (p.t >= p.life) continue;
      const k = p.t / p.life;
      if (p.t >= 0) {
        const drag = Math.exp(-p.drag * dt);
        p.vx *= drag; p.vz *= drag; p.vy = p.vy * drag - p.g * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.floor !== undefined && p.y < p.floor) { p.y = p.floor; p.vy *= -0.35; p.vx *= 0.6; p.vz *= 0.6; }
        p.a += p.spin * dt;
      }
      const fade = p.t < 0 ? 0 : Math.min(1, k * 8) * (1 - k) ** p.ease;
      this.pos.setXYZW(n, p.x, p.y, p.z, p.size * (1 + (p.grow - 1) * k));
      if (p.shape === 1) this.vel.setXYZW(n, p.vx, p.vy, p.vz, 1);
      else this.vel.setXYZW(n, p.a, 0, 0, p.shape);
      this.col.setXYZW(n, p.r, p.gr, p.b, p.alpha * fade);
      list[n++] = p;
    }
    list.length = n;
    this.g.instanceCount = n;
    this.mesh.visible = n > 0;
    if (n) this.pos.needsUpdate = this.vel.needsUpdate = this.col.needsUpdate = true;
  }
}

export class Fx {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.glow = new Sprites(this.group, 2600, true);
    this.solid = new Sprites(this.group, 1400, false);
    this.scale = 1;
    this.temp = [];
    this.lights = [0, 1, 2, 3].map(() => {
      const l = new THREE.PointLight(0xffffff, 0, 7, 1.7);
      this.group.add(l);
      return { l, t: 1, life: 1, power: 0 };
    });
    this.lightAt = 0;
    this.shake = 0;
    this.beamGeo = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true);
    this.beamGeo.translate(0, 0.5, 0);
    this.beamGeo.rotateX(Math.PI / 2);
    this.discGeo = new THREE.CircleGeometry(1, 48);
    this.discGeo.rotateX(-Math.PI / 2);
  }
  emit(o) {
    const n = Math.max(1, Math.round((o.n || 1) * (o.n > 2 ? this.scale : 1)));
    const sys = o.solid ? this.solid : this.glow;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = rand(o.speed?.[0] ?? 0, o.speed?.[1] ?? 0);
      const el = o.up ?? 0.5;
      const flat = Math.sqrt(1 - Math.min(1, el * Math.random()) ** 2);
      const r = (o.r || 0) * Math.sqrt(Math.random());
      C.set(Array.isArray(o.color) ? o.color[i % o.color.length] : o.color ?? 0xffffff);
      const b = o.bright ?? 1;
      sys.add({
        x: o.x + Math.cos(a) * r + (o.dx || 0) * i, y: o.y + rand(0, o.h || 0), z: o.z + Math.sin(a) * r + (o.dz || 0) * i,
        vx: Math.cos(a) * sp * flat + (o.vx || 0), vy: sp * el * rand(0.3, 1.2) + (o.vy || 0), vz: Math.sin(a) * sp * flat + (o.vz || 0),
        g: o.g ?? 0, drag: o.drag ?? 1.5, life: rand(...(o.life || [0.4, 0.8])), t: -(o.delay || 0) * Math.random(), size: rand(...(o.size || [0.08, 0.16])), grow: o.grow ?? 1,
        shape: o.shape ?? 0, spin: rand(-1, 1) * (o.spin ?? 0), a: Math.random() * 6.28, ease: o.ease ?? 1, alpha: o.alpha ?? 1, r: C.r * b, gr: C.g * b, b: C.b * b, floor: o.floor,
      });
    }
  }
  flash(x, y, z, color, power = 30, life = 0.35) {
    const slot = this.lights[this.lightAt++ % this.lights.length];
    slot.l.position.set(x, y, z);
    slot.l.color.set(color);
    slot.t = 0;
    slot.life = life;
    slot.power = power * 0.3;
  }
  #temp(mesh, life, tick) {
    this.group.add(mesh);
    const e = { mesh, t: 0, life, tick };
    this.temp.push(e);
    return e;
  }
  // Expanding ring on the ground.
  ring(x, y, z, r, color, life = 0.55, width = 0.14, bright = 1.6) {
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uK: { value: 0 }, uW: { value: width }, uC: { value: new THREE.Color(color).multiplyScalar(bright) } },
      vertexShader: "varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
      fragmentShader: `varying vec2 vP; uniform float uK, uW; uniform vec3 uC; ${NOISE}
        void main(){ float r = length(vP); float e = 1. - pow(1. - uK, 3.); float a = smoothstep(uW, 0., abs(r - e * .93)) + smoothstep(e, 0., r) * .16; a *= .7 + .5 * vnoise(vP * 9.); gl_FragColor = vec4(uC, a * (1. - uK) * (1. - uK)); }`,
    });
    const m = new THREE.Mesh(this.discGeo, mat);
    m.position.set(x, y + 0.1, z);
    m.scale.setScalar(r * 1.08);
    m.renderOrder = 9;
    this.#temp(m, life, (k) => (mat.uniforms.uK.value = k));
  }
  // Standing patch on the ground: puddle / lava / cloud footprint.
  patch(kind, x, y, z, r) {
    const colors = { puddle: 0x5fd8ff, lava: 0xff6a1e, cloud: 0xa8d63a };
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: kind === "lava" ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { uTime: shared.uTime, uA: { value: 0 }, uC: { value: new THREE.Color(colors[kind]) }, uKind: { value: { puddle: 0, lava: 1, cloud: 2 }[kind] } },
      vertexShader: "varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
      fragmentShader: `varying vec2 vP; uniform float uTime, uA, uKind; uniform vec3 uC; ${NOISE}
        void main(){ float r = length(vP); float n = fbm(vP * 2.4 + (uKind > .5 && uKind < 1.5 ? uTime * .25 : 0.) + uC.rg * 4.); float edge = smoothstep(1., .72, r + (n - .5) * .6); vec3 c = uC; float a = edge;
          if (uKind < .5) { float w = vnoise(vP * 7. + uTime * 1.2); c = mix(uC * .7, vec3(1.), smoothstep(.72, .9, w) * .8); a *= .62; }
          else if (uKind < 1.5) { float cr = smoothstep(.12, .0, abs(fbm(vP * 3. + uTime * .12) - .5)); c = mix(vec3(.5,.06,.0), vec3(1.6,.8,.2), cr); a *= .85; }
          else a *= .34 + .25 * n;
          gl_FragColor = vec4(c, a * uA); }`,
    });
    const m = new THREE.Mesh(this.discGeo, mat);
    m.position.set(x, y + 0.07, z);
    m.scale.setScalar(r * 1.1);
    m.renderOrder = 8;
    this.group.add(m);
    return { mesh: m, set: (a) => (mat.uniforms.uA.value = a), free: () => { m.removeFromParent(); mat.dispose(); } };
  }
  beam(color, radius = 0.05, bright = 1.1) {
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: shared.uTime, uC: { value: new THREE.Color(color).multiplyScalar(bright) }, uA: { value: 1 }, uL: { value: 1 } },
      vertexShader: "varying vec3 vN, vV; varying float vZ; void main(){ vec4 v = modelViewMatrix * vec4(position,1.); vN = normalize(normalMatrix * normal); vV = normalize(-v.xyz); vZ = position.z; gl_Position = projectionMatrix * v; }",
      fragmentShader: `varying vec3 vN, vV; varying float vZ; uniform float uTime, uA, uL; uniform vec3 uC; ${NOISE}
        void main(){ float f = pow(abs(dot(vN, vV)), 1.6); float n = .75 + .5 * vnoise(vec2(vZ * uL * 5. - uTime * 16., 2.)); gl_FragColor = vec4(uC * (f * n + pow(f, 6.) * .7), uA * f); }`,
    });
    const m = new THREE.Mesh(this.beamGeo, mat);
    m.frustumCulled = false;
    m.renderOrder = 13;
    m.visible = false;
    this.group.add(m);
    const b = new THREE.Vector3();
    return {
      mesh: m, mat, radius,
      set: (from, to, k = 1, alpha = 1) => {
        m.visible = true;
        m.position.copy(from);
        m.lookAt(b.copy(to));
        const len = from.distanceTo(to);
        m.scale.set(radius * k, radius * k, len);
        mat.uniforms.uL.value = len;
        mat.uniforms.uA.value = alpha;
      },
      hide: () => (m.visible = false),
      free: () => { m.removeFromParent(); mat.dispose(); },
    };
  }
  shot(from, to, color, radius, life = 0.3) {
    const b = this.beam(color, radius);
    b.set(from, to);
    this.group.remove(b.mesh);
    this.#temp(b.mesh, life, (k) => {
      const w = radius * (1 - k) ** 1.5;
      b.mesh.scale.x = b.mesh.scale.y = Math.max(0.001, w);
      b.mat.uniforms.uA.value = 1 - k;
    });
  }
  // Jagged, forking, camera-independent lightning built from thin crossed ribbons.
  bolt(from, to, color = 0xc89bff, width = 0.05, life = 0.22, forks = 2) {
    const make = (a, b, rough) => {
      let pts = [a.clone(), b.clone()];
      for (let i = 0; i < 4; i++) {
        const out = [pts[0]];
        for (let j = 1; j < pts.length; j++) {
          const m = pts[j - 1].clone().lerp(pts[j], rand(0.4, 0.6));
          const d = pts[j - 1].distanceTo(pts[j]) * rough;
          m.x += rand(-d, d); m.y += rand(-d, d); m.z += rand(-d, d);
          out.push(m, pts[j]);
        }
        pts = out;
      }
      return pts;
    };
    const pos = [];
    const idx = [];
    const ribbon = (pts, w) => {
      for (const [ux, uy, uz] of [[0, 1, 0], [0.7, 0, 0.7]]) {
        const base = pos.length / 3;
        pts.forEach((p, i) => {
          const s = w * (1 - (i / pts.length) * 0.4);
          pos.push(p.x - ux * s, p.y - uy * s, p.z - uz * s, p.x + ux * s, p.y + uy * s, p.z + uz * s);
          if (i) idx.push(base + i * 2 - 2, base + i * 2 - 1, base + i * 2, base + i * 2 - 1, base + i * 2 + 1, base + i * 2);
        });
      }
    };
    const main = make(from, to, 0.2);
    ribbon(main, width);
    for (let f = 0; f < forks; f++) {
      const s = main[Math.floor(rand(3, main.length - 3))];
      ribbon(make(s, s.clone().add(new THREE.Vector3(rand(-0.8, 0.8), rand(-0.3, 0.6), rand(-0.8, 0.8))), 0.25), width * 0.45);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    m.frustumCulled = false;
    m.renderOrder = 13;
    m.userData.own = true;
    this.#temp(m, life, (k) => (m.material.opacity = k < 0.35 ? 1 : Math.random() * (1 - k) * 1.4));
  }
  // Sphere shell for shields, freezes and explosions.
  bubble(x, y, z, r, color, life = 0.5, bright = 1.4) {
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uK: { value: 0 }, uC: { value: new THREE.Color(color).multiplyScalar(bright) } },
      vertexShader: "varying vec3 vN, vV; void main(){ vec4 v = modelViewMatrix * vec4(position,1.); vN = normalize(normalMatrix * normal); vV = normalize(-v.xyz); gl_Position = projectionMatrix * v; }",
      fragmentShader: "varying vec3 vN, vV; uniform float uK; uniform vec3 uC; void main(){ float f = pow(1. - abs(dot(vN, vV)), 2.); gl_FragColor = vec4(uC, (f + .12 * (1. - uK)) * (1. - uK)); }",
    });
    const m = new THREE.Mesh(SPHERE, mat);
    m.position.set(x, y, z);
    m.renderOrder = 10;
    this.#temp(m, life, (k) => {
      mat.uniforms.uK.value = k;
      m.scale.setScalar(r * (1 - (1 - k) ** 3) + 0.05);
    });
  }
  update(dt) {
    this.glow.update(dt);
    this.solid.update(dt);
    this.shake = Math.max(0, this.shake - dt * 2.2);
    for (const s of this.lights) {
      s.t += dt;
      const k = Math.min(1, s.t / s.life);
      s.l.intensity = s.power * (1 - k) ** 2;
    }
    this.temp = this.temp.filter((e) => {
      e.t += dt;
      const k = Math.min(1, e.t / e.life);
      e.tick(k);
      if (k < 1) return true;
      e.mesh.removeFromParent();
      if (e.mesh.userData.own) e.mesh.geometry.dispose();
      e.mesh.material.dispose();
      return false;
    });
  }
  dispose() {
    this.group.removeFromParent();
  }
}
const SPHERE = new THREE.SphereGeometry(1, 28, 20);
