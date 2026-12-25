import * as THREE from "three";
import { shared } from "./rig.js";
import { S, sdf, join, rock } from "./geo.js";

export const NOISE = /* glsl */ `
  float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
  float fbm(vec2 p){ float a = .5, s = 0.; for(int i=0;i<5;i++){ s += a*vnoise(p); p = p*2.03 + 17.; a *= .5; } return s; }`;

const lerp = THREE.MathUtils.lerp;

// Sky dome, cloud sea, distant islets, and the light rig that swings from day to night.
export class Atmosphere {
  constructor(scene, look) {
    this.scene = scene;
    this.look = look;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.k = 0; // 0 day, 1 night
    this.target = 0;
    this.storm = 0;
    this.stormTarget = 0;
    const c = (h) => new THREE.Color(h);
    this.pal = Object.fromEntries(["day", "night"].map((p) => [p, Object.fromEntries(Object.entries(look[p]).map(([k, v]) => [k, c(v)]))]));

    this.u = {
      uTime: shared.uTime,
      uK: { value: 0 },
      uTop: { value: c(0) }, uMid: { value: c(0) }, uLow: { value: c(0) },
      uSun: { value: new THREE.Vector3(0, 1, 0) }, uMoon: { value: new THREE.Vector3(0, 1, 0) },
      uSunC: { value: this.pal.day.sun }, uAurora: { value: this.pal.night.aurora }, uStorm: { value: 0 },
    };
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(180, 48, 32),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.u,
        vertexShader: "varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
        fragmentShader: /* glsl */ `
          varying vec3 vD; uniform float uTime, uK, uStorm; uniform vec3 uTop, uMid, uLow, uSun, uMoon, uSunC, uAurora;
          ${NOISE}
          void main(){
            vec3 d = normalize(vD); float h = d.y;
            vec3 c = mix(uLow, uMid, smoothstep(-.12, .22, h)); c = mix(c, uTop, smoothstep(.12, .75, h));
            float sd = max(dot(d, uSun), 0.);
            c += uSunC * (pow(sd, 900.) * 6. + pow(sd, 24.) * .32 + pow(sd, 5.) * .16) * (1. - uK);
            // Moon with a soft halo and mottled face
            float md = dot(d, uMoon); float disc = smoothstep(.9975, .9981, md);
            vec3 side = normalize(cross(uMoon, vec3(0,1,0)));
            vec2 muv = vec2(dot(d, side), d.y - uMoon.y) * 22.;
            c += uK * (disc * vec3(1.25,1.3,1.45) * (.72 + .4 * fbm(muv * 2.)) + pow(max(md,0.), 180.) * vec3(.35,.45,.7) + pow(max(md,0.), 14.) * vec3(.07,.1,.2));
            // Stars
            vec2 suv = vec2(atan(d.z, d.x) * 28., asin(clamp(d.y,-1.,1.)) * 34.);
            vec2 id = floor(suv); float r = hash(id); vec2 o = vec2(hash(id+3.), hash(id+7.)) - .5;
            float st = smoothstep(.09, .0, length(fract(suv) - .5 - o * .6)) * step(.8, r);
            c += uK * st * (.5 + .5 * sin(uTime * (1. + r * 3.) + r * 90.)) * vec3(.9,.95,1.2) * smoothstep(.02,.3,h) * 1.6;
            // Aurora ribbons
            float a = atan(d.z, d.x); float n = fbm(vec2(a * 2.4 + uTime * .03, uTime * .05));
            float bh = (h - .1 - n * .3) * 6.5; float band = exp(-bh * bh);
            float rays = .45 + .55 * vnoise(vec2(a * 34. + n * 9., uTime * .35));
            c += uK * (1. - uStorm * .7) * band * rays * mix(uAurora, uAurora.gbr, smoothstep(.12,.42,h)) * .7;
            // High wisps
            float w = fbm(d.xz / max(h + .18, .08) * 1.3 + uTime * .008);
            c = mix(c, mix(vec3(1.), uMid * 1.25, uK), smoothstep(.52, .85, w) * smoothstep(.02,.35,h) * mix(.6, .18, uK));
            c = mix(c, vec3(dot(c, vec3(.33))) * .55, uStorm * .5);
            gl_FragColor = vec4(c, 1.);
          }`,
      }),
    );
    dome.renderOrder = -10;
    dome.frustumCulled = false;
    this.group.add(dome);

    // Cloud sea: stacked translucent sheets of the same noise read as volume.
    this.cloudU = { uTime: shared.uTime, uLit: { value: c(0xffffff) }, uDark: { value: c(0x8899bb) }, uFogC: { value: c(0xffffff) } };
    const layers = 7;
    for (let i = 0; i < layers; i++) {
      const m = new THREE.Mesh(
        new THREE.CircleGeometry(150, 48),
        new THREE.ShaderMaterial({
          transparent: true, depthWrite: false, fog: false,
          uniforms: { ...this.cloudU, uL: { value: i / (layers - 1) } },
          vertexShader: "varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
          fragmentShader: /* glsl */ `
            varying vec3 vW; uniform float uTime, uL; uniform vec3 uLit, uDark, uFogC; ${NOISE}
            void main(){
              vec2 p = vW.xz * .055 + vec2(uTime * .012, uTime * .005);
              float n = fbm(p + fbm(p * 1.7 + uTime * .01) * .7);
              float dist = length(vW.xz);
              float a = smoothstep(.26 + uL * .34, .44 + uL * .36, n);
              vec3 c = mix(uDark, uLit, clamp(uL * .75 + (n - .4) * 1.2, 0., 1.));
              c = mix(c, uFogC, smoothstep(24., 95., dist));
              a = mix(a, 1., smoothstep(45., 100., dist) * .8) * mix(.95, .62, uL) * smoothstep(150., 120., dist);
              gl_FragColor = vec4(c, a);
            }`,
        }),
      );
      m.rotation.x = -Math.PI / 2;
      m.position.y = -10.5 + i * 0.75;
      m.renderOrder = -5 + i * 0.1;
      this.group.add(m);
    }

    // Distant islets fade into the haze.
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
    const cliff = c(look.cliff[1]);
    const g0 = c(look.ground[0]);
    const g1 = c(look.ground[1]);
    this.islets = [];
    for (let i = 0; i < 7; i++) {
      const body = rock(1, i + 5, 2).warp((p) => { p.y = p.y > 0 ? p.y * 0.28 : p.y * (1.5 + Math.abs(p.y)); p.x *= 1.35; });
      body.paint((p, n, col) => col.copy(n.y > 0.45 ? g0 : cliff).lerp(g1, n.y > 0.45 ? Math.max(0, p.y * 2) : 0).multiplyScalar(n.y > 0.45 ? 1 : 0.8 + 0.2 * Math.sin(p.y * 9)));
      const blobs = [0, 1, 2].map((j) => S.ball(Math.cos(j * 2 + i) * 0.5, 0.52 + (j % 2) * 0.14, Math.sin(j * 2 + i) * 0.4, 0.27));
      const trees = sdf(blobs, { res: 14, k: 0.05, bounds: [[-1, 0.1, -1], [1, 1.1, 1]] }).grad(look.leaf[0], look.leaf[1], 0.2, 0.9);
      const mesh = new THREE.Mesh(join(body, trees).g, mat);
      const a = i * 0.9 + 0.5;
      const r = 58 + (i % 3) * 14;
      const s = 3.4 + ((i * 7) % 5) * 1.1;
      mesh.position.set(Math.cos(a) * r, -5 + (i % 4) * 3.4, Math.sin(a) * r);
      mesh.scale.setScalar(s);
      mesh.rotation.y = i * 1.3;
      mesh.userData.y = mesh.position.y;
      this.islets.push(mesh);
      this.group.add(mesh);
    }

    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = true;
    const cam = this.sun.shadow.camera;
    cam.left = cam.bottom = -16;
    cam.right = cam.top = 16;
    cam.near = 5;
    cam.far = 75;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.035;
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x445566, 1);
    this.group.add(this.sun, this.sun.target, this.hemi);
    scene.fog = new THREE.Fog(0xffffff, 32, 95);
    this.update(0, true);
  }
  setNight(on) {
    this.target = on ? 1 : 0;
  }
  update(dt, instant = false) {
    this.k = instant ? this.target : this.k + Math.sign(this.target - this.k) * Math.min(Math.abs(this.target - this.k), dt / 3.2);
    this.storm += (this.stormTarget - this.storm) * Math.min(1, dt * 2);
    const k = this.k * this.k * (3 - 2 * this.k);
    const { day, night } = this.pal;
    const u = this.u;
    u.uK.value = k;
    u.uStorm.value = this.storm;
    shared.uNight.value = k;
    // A warm band washes through halfway between day and night.
    const dusk = Math.sin(k * Math.PI);
    u.uTop.value.copy(day.top).lerp(night.top, k);
    u.uMid.value.copy(day.mid).lerp(night.mid, k).lerp(DUSK_MID, dusk * 0.55);
    u.uLow.value.copy(day.low).lerp(night.low, k).lerp(DUSK_LOW, dusk * 0.75);
    const sunA = lerp(0.95, -0.35, k);
    u.uSun.value.set(-0.62 * Math.cos(sunA), Math.sin(sunA), -0.55 * Math.cos(sunA)).normalize();
    u.uMoon.value.set(0.2, lerp(-0.3, 0.125, k), -0.95).normalize();
    // One shadow light: sun by day, moon by night, crossfading at low intensity.
    const day01 = Math.max(0, 1 - k * 2.2);
    const night01 = Math.max(0, k * 2.2 - 1.2);
    if (day01 > 0) {
      this.sun.position.set(-12, 22 - k * 24, 11).normalize().multiplyScalar(36);
      this.sun.color.copy(day.sun).lerp(DUSK_LOW, Math.min(1, dusk));
      this.sun.intensity = 2.9 * day01 * (1 - this.storm * 0.4);
    } else {
      this.sun.position.set(13, 20, 6).normalize().multiplyScalar(36);
      this.sun.color.set(0xa9c0ff);
      this.sun.intensity = 1.55 * night01 * (1 - this.storm * 0.3);
    }
    this.hemi.color.copy(u.uMid.value).lerp(WHITE, lerp(0.35, 0.12, k));
    this.hemi.groundColor.copy(this.pal.day.low).lerp(night.low, k).multiplyScalar(0.5);
    this.hemi.intensity = lerp(0.95, 0.85, k);
    this.scene.environmentIntensity = lerp(0.38, 0.2, k);
    this.scene.fog.color.copy(day.fog).lerp(night.fog, k).lerp(DUSK_LOW, dusk * 0.4);
    shared.uRim.value.copy(night.low).lerp(day.sun, 1 - k).multiplyScalar(lerp(0.7, 1.7, k));
    this.cloudU.uLit.value.copy(WHITE).lerp(night.low, k * 0.92).lerp(DUSK_LOW, dusk * 0.6);
    this.cloudU.uDark.value.copy(day.mid).lerp(night.mid, k).lerp(DUSK_MID, dusk * 0.5);
    this.cloudU.uFogC.value.copy(u.uLow.value);
    for (let i = 0; i < this.islets.length; i++) this.islets[i].position.y = this.islets[i].userData.y + Math.sin(shared.uTime.value * 0.25 + i * 1.7) * 0.35;
  }
  dispose() {
    this.group.removeFromParent();
    this.group.traverse((o) => {
      o.geometry?.dispose();
      o.material?.dispose?.();
    });
  }
}
const WHITE = new THREE.Color(1, 1, 1);
const DUSK_LOW = new THREE.Color(0xff9a5c);
const DUSK_MID = new THREE.Color(0xb06a9c);
