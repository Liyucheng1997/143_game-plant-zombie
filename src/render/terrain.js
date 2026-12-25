import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { STEP_H, makeRng, fbm2 } from "../sim/hex.js";
import { flowField } from "../sim/island.js";
import { NOISE } from "./atmosphere.js";
import { shared, Flock, creatureMaterial } from "./rig.js";
import { buildTree, buildRock, buildHeartTree, buildRift, buildIsleRoot } from "./models/props.js";

export const MARK = { none: 0, ok: 1, bad: 2, hover: 3, pick: 4 };
const DEPTH = 3.4;

function hexTile() {
  const rings = [[0, 0], [0.5, 0], [0.93, 0], [0.978, -0.018], [0.995, -0.06], [0.996, -0.3], [0.99, -0.8], [0.985, -1.6], [0.98, -DEPTH]];
  const pos = [];
  const idx = [];
  const sub = 4; // points per hex side, so the grassy lip can ripple
  const n = 6 * sub;
  const corner = (i) => { const a = (Math.PI / 3) * i + Math.PI / 6; return [Math.cos(a), Math.sin(a)]; };
  rings.forEach(([r, y]) => {
    for (let i = 0; i < n; i++) {
      const [ax, az] = corner(Math.floor(i / sub));
      const [bx, bz] = corner(Math.floor(i / sub) + 1);
      const t = (i % sub) / sub;
      pos.push((ax + (bx - ax) * t) * r, y, (az + (bz - az) * t) * r);
    }
  });
  for (let j = 0; j < rings.length - 1; j++)
    for (let i = 0; i < n; i++) {
      const a = j * n + i, b = j * n + ((i + 1) % n), c = a + n, d = b + n;
      idx.push(a, b, c, b, d, c);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export class Terrain {
  constructor(scene, world, look, quality = 1) {
    this.world = world;
    this.look = look;
    this.group = new THREE.Group();
    scene.add(this.group);
    const { tiles } = world;
    const N = tiles.length;
    this.N = N;
    this.y = new Float32Array(N); // animated surface height per tile
    this.vy = new Float32Array(N);
    this.flowDirty = true;

    // Tile data shared with the grass: height, grass scale, scorch, frost.
    this.data = new Float32Array(N * 4);
    this.tex = new THREE.DataTexture(this.data, N, 1, THREE.RGBAFormat, THREE.FloatType);
    this.tex.needsUpdate = true;

    this.u = {
      uTime: shared.uTime, uNight: shared.uNight,
      uG0: { value: new THREE.Color(look.ground[0]) }, uG1: { value: new THREE.Color(look.ground[1]) }, uDry: { value: new THREE.Color(look.dry) },
      uC0: { value: new THREE.Color(look.cliff[0]) }, uC1: { value: new THREE.Color(look.cliff[1]) }, uC2: { value: new THREE.Color(look.cliff[2]) },
      uLey: { value: new THREE.Color(look.heart[1]) }, uGlowC: { value: new THREE.Color(look.heart[0]) },
      uRange: { value: new THREE.Vector4(0, 0, 0, 0) }, uAim: { value: new THREE.Vector4(0, 0, 0, 0) }, uAimC: { value: new THREE.Color(0xffffff) },
      uFlowA: { value: 1 }, uRain: { value: new THREE.Vector4(0, 0, 0, 0) }, uHeart: { value: new THREE.Vector3(world.heartTile.x, 1, world.heartTile.z) },
    };
    const geo = hexTile();
    this.aInfo = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); // water, ley, mark, occupied
    this.aoA = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3);
    this.aoB = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3);
    this.aFlow = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3); // in-mask, out dir, alpha
    geo.setAttribute("aInfo", this.aInfo);
    geo.setAttribute("aoA", this.aoA);
    geo.setAttribute("aoB", this.aoB);
    geo.setAttribute("aFlow", this.aFlow);
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader
        .replace("#include <common>", `#include <common>
          attribute vec4 aInfo; attribute vec3 aoA, aoB, aFlow; varying vec4 vInfo; varying vec3 vAoA, vAoB, vFlow, vL, vWP; varying float vTopN;`)
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          vInfo = aInfo; vAoA = aoA; vAoB = aoB; vFlow = aFlow; vL = position; vTopN = normal.y;
          vWP = (instanceMatrix * vec4(position, 1.)).xyz;`);
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", `#include <common>
          varying vec4 vInfo; varying vec3 vAoA, vAoB, vFlow, vL, vWP; varying float vTopN;
          uniform float uTime, uNight, uFlowA; uniform vec3 uG0, uG1, uDry, uC0, uC1, uC2, uLey, uGlowC, uAimC, uHeart; uniform vec4 uRange, uAim, uRain;
          ${NOISE}
          vec3 gGlow;
          float edgeD(int i, vec2 p){ float a = float(i) * 1.0471976; return .8660254 - dot(p, vec2(cos(a), sin(a))); }
          float seg(vec2 p, vec2 b, out float t){ t = clamp(dot(p, b) / dot(b, b), 0., 1.); return length(p - b * t); }`)
        .replace("#include <color_fragment>", `
          gGlow = vec3(0.);
          vec2 w = vWP.xz; float topness = smoothstep(.45, .8, vTopN);
          float n1 = fbm(w * .55), n2 = fbm(w * 2.6 + 9.), n3 = vnoise(w * 11.);
          vec3 grass = mix(uG0, uG1, clamp(n1 * 1.15 - .12 + vWP.y * .13, 0., 1.));
          grass = mix(grass, uDry, smoothstep(.6, .8, fbm(w * .8 + 40.)) * .55);
          grass *= .84 + .24 * n2 + .1 * n3;
          vec3 bed = mix(uDry, uC1, .35 + .4 * n2) * .8;
          vec3 topC = mix(grass, bed, vInfo.x);
          // Cliff strata, with turf hanging over the lip in uneven tufts
          float ang = atan(vL.z, vL.x);
          float sy = vWP.y * 3.1 + fbm(vec2(ang * 2.2 + vWP.x, vWP.z)) * 1.6;
          vec3 cliff = mix(uC0, uC1, smoothstep(.3, .7, fract(sy * .5)));
          cliff = mix(cliff, uC2, step(.8, fract(sy * .27 + .2)) * .7);
          cliff *= .72 + .5 * fbm(vec2(ang * 5. + vWP.x * 2., vWP.y * 4.));
          cliff *= mix(1., .55, smoothstep(-.4, -2.2, vWP.y));
          float hang = .13 + .16 * vnoise(vec2(ang * 9. + vWP.x * 3., vWP.z * 3.)) + .06 * n3;
          float turf = smoothstep(hang + .025, hang - .025, -vL.y) * (1. - vInfo.x);
          vec3 col = mix(cliff, mix(cliff * .8, grass * .82, turf), 1.);
          col = mix(col, topC, topness);
          // Contact shading from taller neighbours, and soft seams between tiles
          float ao = 0., e;
          for (int i = 0; i < 3; i++) { e = edgeD(i, vL.xz); ao = max(ao, clamp(vAoA[i], 0., 1.6) * exp(-e * 5.)); e = edgeD(i + 3, vL.xz); ao = max(ao, clamp(vAoB[i], 0., 1.6) * exp(-e * 5.)); }
          col *= 1. - clamp(ao, 0., 1.) * .5 * topness;
          float rr = length(vL.xz);
          float hexR = 0.; for (int i = 0; i < 6; i++) hexR = max(hexR, .8660254 - edgeD(i, vL.xz));
          col *= 1. - smoothstep(.835, .866, hexR) * .1 * topness;
          col *= 1. - vInfo.w * .42 * smoothstep(.72, .1, rr) * topness;
          // Worn footpath and flowing guide lights along enemy routes
          float on = vFlow.z;
          if (on > .01 && topness > .1) {
            float best = 9., s = 0., t; float mask = vFlow.x + .5;
            for (int i = 0; i < 6; i++) { float bit = mod(floor(mask / exp2(float(i))), 2.); if (bit > .5) { float a = float(i) * 1.0471976; float d = seg(vL.xz, vec2(cos(a), sin(a)) * .8660254, t); if (d < best) { best = d; s = 1. - t; } } }
            if (vFlow.y > -.5) { float a = vFlow.y * 1.0471976; float d = seg(vL.xz, vec2(cos(a), sin(a)) * .8660254, t); if (d < best) { best = d; s = 1. + t; } }
            float wear = smoothstep(.5 + .2 * n2, .12, best);
            col = mix(col, mix(uDry, uC1, .45) * (.75 + .35 * n2), wear * .72 * on * topness * (1. - vInfo.x));
            float dash = fract(s * 1.5 - uTime * .55); dash = smoothstep(0., .5, dash) * smoothstep(1., .8, dash);
            float line = smoothstep(.075, .03, best + (1. - dash) * .05) * dash;
            gGlow += mix(vec3(1.,.42,.16), vec3(1.,.55,.25), uNight) * line * on * uFlowA * 1.1 * topness;
          }
          // Ley tiles: rotating runes
          if (vInfo.y > .5 && topness > .1) {
            float ra = atan(vL.z, vL.x) + uTime * .15;
            float ring = smoothstep(.02, .0, abs(rr - .6)) + smoothstep(.015, .0, abs(rr - .5)) * step(.35, fract(ra * 1.9099));
            float star = smoothstep(.02, .0, abs(rr - .3 - .1 * cos(ra * 6.))) ;
            gGlow += uLey * (ring + star * .8 + smoothstep(.62, 0., rr) * .16) * (.55 + .2 * sin(uTime * 1.6 + vWP.x)) * (.55 + uNight * .9) * topness;
          }
          // Placement marks, range circle and spell reticle painted onto the relief
          float edge = smoothstep(.7, .845, hexR);
          vec3 mk = vInfo.z > 3.5 ? vec3(1.,.78,.3) : vInfo.z > 2.5 ? vec3(1.) : vInfo.z > 1.5 ? vec3(1.,.22,.16) : vec3(.45,1.,.6);
          if (vInfo.z > .5) gGlow += mk * topness * (edge * (vInfo.z > 2.5 ? .8 : .1) + (vInfo.z > 2.5 ? .06 : .025));
          float rd = distance(w, uRange.xy);
          if (uRange.z > 0.) { gGlow += vec3(1.,.8,.42) * uRange.w * topness * (smoothstep(.055, .0, abs(rd - uRange.z)) * .95 + step(rd, uRange.z) * .05); }
          float ad = distance(w, uAim.xy);
          if (uAim.z > 0.) { float aa = atan(w.y - uAim.y, w.x - uAim.x) + uTime; gGlow += uAimC * uAim.w * topness * (smoothstep(.07, .0, abs(ad - uAim.z)) * (.6 + .4 * step(.5, fract(aa * 1.9099))) + smoothstep(.04, 0., abs(ad - uAim.z * .55)) * .4 + step(ad, uAim.z) * .09); }
          // Rain darkens the ground and rings it with ripples
          float wd = distance(w, uRain.xy);
          if (uRain.w > .01 && wd < uRain.z) {
            float soak = smoothstep(uRain.z, uRain.z * .75, wd) * uRain.w; col *= 1. - soak * .32;
            vec2 rq = w * 2.6, ri = floor(rq); float ph = fract(uTime * 1.5 + hash(ri)); float rl = length(fract(rq) - .5);
            gGlow += vec3(.55,.8,1.) * soak * topness * smoothstep(.07, 0., abs(rl - ph * .48)) * (1. - ph) * .55;
          }
          // Heart light pools on the ground at night
          gGlow += uGlowC * col * uNight * exp(-distance(w, uHeart.xz) * .5) * uHeart.y * .5;
          diffuseColor.rgb = col;`)
        .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(.95, .35, vInfo.x);")
        .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += gGlow;");
    };
    this.tilesMesh = new THREE.InstancedMesh(geo, mat, N);
    this.tilesMesh.castShadow = this.tilesMesh.receiveShadow = true;
    this.tilesMesh.frustumCulled = false;
    this.group.add(this.tilesMesh);

    this.#water(tiles);
    this.#grass(tiles, quality);
    this.#underside(tiles);

    this.creatureMat = creatureMaterial();
    this.trees = [1, 2, 3, 4].map((s) => new Flock(this.group, { parts: { body: { shape: buildTree(look, s + world.seed * 10) } } }, 40, this.creatureMat));
    this.rocks = [1, 2].map((s) => new Flock(this.group, { parts: { body: { shape: buildRock(look, s + world.seed) } } }, 40, this.creatureMat));
    this.props = new Map();
    for (const t of tiles) if (t.ob) this.#addProp(t);

    this.#landmarks();
    for (let i = 0; i < N; i++) this.y[i] = this.targetY(tiles[i]);
    this.refresh(true);
  }
  targetY(t) {
    return t.kind === "water" ? -0.36 : t.h * STEP_H;
  }
  // Where feet touch: water is waded through, not walked on.
  ground(i) {
    return this.world.tiles[i].kind === "water" ? -0.22 : this.y[i];
  }

  #water(tiles) {
    const look = this.look;
    const g = new THREE.CircleGeometry(1.0, 6);
    g.rotateZ(Math.PI / 6);
    g.rotateX(-Math.PI / 2);
    this.waterU = { uTime: shared.uTime, uNight: shared.uNight, uA: { value: new THREE.Color(look.water[0]) }, uB: { value: new THREE.Color(look.water[1]) } };
    this.shore = new THREE.InstancedBufferAttribute(new Float32Array(this.N * 2), 2);
    g.setAttribute("aShore", this.shore);
    const m = new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.08, metalness: 0.1, depthWrite: false });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.waterU);
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWP, vL; attribute vec2 aShore; varying vec2 vShore;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvL = position; vShore = aShore; vWP = (instanceMatrix * vec4(position,1.)).xyz;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
        varying vec3 vWP, vL; varying vec2 vShore; uniform float uTime, uNight; uniform vec3 uA, uB; ${NOISE}`)
        .replace("#include <normal_fragment_maps>", `
          vec2 q = vWP.xz * 2.1; float e = .08;
          float h0 = fbm(q + uTime * .22) + fbm(q * 1.7 - uTime * .17);
          float hx = fbm(q + vec2(e,0.) + uTime * .22) + fbm((q + vec2(e,0.)) * 1.7 - uTime * .17);
          float hz = fbm(q + vec2(0.,e) + uTime * .22) + fbm((q + vec2(0.,e)) * 1.7 - uTime * .17);
          normal = normalize(mat3(viewMatrix) * vec3((h0 - hx) * 2.4, 1., (h0 - hz) * 2.4));`)
        .replace("#include <color_fragment>", `
          float d = 1.; float mask = vShore.x + .5;
          for (int i = 0; i < 6; i++) if (mod(floor(mask / exp2(float(i))), 2.) > .5) { float a = float(i) * 1.0471976; d = min(d, .8660254 - dot(vL.xz, vec2(cos(a), sin(a)))); }
          float nn = fbm(vWP.xz * 3. + uTime * .2);
          float foam = smoothstep(.13 + nn * .16 + .03 * sin(uTime * 1.4 + vWP.x * 2.), .02, d);
          float caust = pow(1. - abs(vnoise(vWP.xz * 3.2 + uTime * .5) * 2. - 1.), 7.) * .5;
          diffuseColor.rgb = mix(mix(uB, uA, clamp(d * 1.5 + .15, 0., 1.)), vec3(1.), foam * .85) + caust * uB * .5;
          diffuseColor.a = mix(.78, .96, foam);`)
        .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += uB * (foam * .2 + caust * .3) * (.12 + uNight * .3);");
    };
    this.waterMesh = new THREE.InstancedMesh(g, m, this.N);
    this.waterMesh.frustumCulled = false;
    this.waterMesh.receiveShadow = true;
    this.group.add(this.waterMesh);

    // Waterfalls wherever a pool meets the void.
    const falls = [];
    for (const t of tiles) {
      if (t.kind !== "water") continue;
      t.nb.forEach((n, i) => {
        if (n >= 0 || falls.length > 9) return;
        const a = (i * Math.PI) / 3;
        const f = new THREE.PlaneGeometry(0.96, 7, 4, 18);
        const p = f.attributes.position;
        for (let k = 0; k < p.count; k++) {
          const v = (3.5 - p.getY(k)) / 7;
          const out = 0.86 + 0.5 * Math.sqrt(v);
          const side = p.getX(k) * (1 + v * 0.35);
          p.setXYZ(k, t.x + Math.cos(a) * out - Math.sin(a) * side, -0.17 - v * v * 7 - v * 0.2, t.z + Math.sin(a) * out + Math.cos(a) * side);
        }
        falls.push(f);
      });
    }
    if (falls.length) {
      this.falls = new THREE.Mesh(mergeGeometries(falls), new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.waterU,
        vertexShader: "varying vec2 vUv; varying vec3 vP; void main(){ vUv = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
        fragmentShader: `varying vec2 vUv; varying vec3 vP; uniform float uTime, uNight; uniform vec3 uA, uB; ${NOISE}
          void main(){ float v = 1. - vUv.y; float n = fbm(vec2(vUv.x * 9. + vP.x * 3., v * 5. - uTime * 1.9)); float n2 = fbm(vec2(vUv.x * 24., v * 9. - uTime * 3.));
            vec3 c = mix(uA, uB, n * 1.2); c = mix(c, vec3(1.), smoothstep(.5,.75,n2) * .8 + smoothstep(.5, 1., v) * .4); c *= mix(1., .5, uNight);
            float a = smoothstep(0.,.12,vUv.x) * smoothstep(1.,.88,vUv.x) * smoothstep(1., .45, v) * (.5 + .5 * n); gl_FragColor = vec4(c, a); }`,
      }));
      this.group.add(this.falls);
    }
  }

  #grass(tiles, quality) {
    const rng = makeRng(this.world.seed + 5);
    const per = Math.round(300 * quality);
    const count = this.N * per;
    const blade = new THREE.InstancedBufferGeometry();
    // Tapered blade with a mid bend.
    blade.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.38, 0.45, 0, 0.38, 0.45, 0, 0, 1, 0], 3));
    blade.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    blade.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]);
    const a = new Float32Array(count * 4); // x, z, angle, height
    const b = new Float32Array(count * 2); // tile, tint
    let k = 0;
    for (const t of tiles)
      for (let i = 0; i < per; i++) {
        let x, z;
        do {
          x = rng.range(-0.87, 0.87);
          z = rng.range(-1, 1);
        } while (Math.abs(z) + Math.abs(x) * 0.577 > 0.97);
        const wx = t.x + x;
        const wz = t.z + z;
        const clump = fbm2(wx * 1.7 + 30, wz * 1.7 + 30, 2);
        a.set([wx, wz, rng() * Math.PI, (0.1 + 0.17 * rng()) * (0.4 + clump * 1.3)], k * 4);
        b.set([t.i, rng() * 0.6 + clump * 0.5], k * 2);
        k++;
      }
    blade.setAttribute("aA", new THREE.InstancedBufferAttribute(a, 4));
    blade.setAttribute("aB", new THREE.InstancedBufferAttribute(b, 2));
    blade.instanceCount = count;
    const u = {
      uTime: shared.uTime, uNight: shared.uNight, uTiles: { value: this.tex }, uB0: { value: new THREE.Color(this.look.blade[0]) }, uB1: { value: new THREE.Color(this.look.blade[1]) },
      uHeart: this.u.uHeart, uGlowC: this.u.uGlowC,
    };
    const field = (extraVertex) => `
        attribute vec4 aA; attribute vec2 aB; uniform sampler2D uTiles; uniform float uTime; varying float vT, vTint; varying vec2 vW;
        ${NOISE}
        vec3 place(vec3 p) {
          vec4 d = texelFetch(uTiles, ivec2(int(aB.x + .5), 0), 0);
          float s = sin(aA.z), c = cos(aA.z); float h = aA.w * d.y; vT = p.y; vTint = aB.y; vW = aA.xy;
          ${extraVertex}
        }`;
    const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>
        ${field(`
          float w = .034 * step(.02, h); vec3 q = vec3(p.x * w * c, p.y * h, p.x * w * s);
          float gust = vnoise(aA.xy * .35 - uTime * vec2(.8,.45)) ; float bend = (gust * 1.1 - .2 + .12 * sin(uTime * 2.6 + aA.x * 3. + aA.z)) * p.y * p.y * h * 1.1;
          q.x += bend; q.z += bend * .55 + s * p.y * p.y * h * .4; return q + vec3(aA.x, d.x - .01, aA.y);`)}`)
        .replace("#include <begin_vertex>", "vec3 transformed = place(position);");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vT, vTint; varying vec2 vW; uniform vec3 uB0, uB1, uHeart, uGlowC; uniform float uNight;")
        .replace("#include <normal_fragment_begin>", "vec3 normal = normalize(mat3(viewMatrix) * vec3(0., 1., 0.)); vec3 nonPerturbedNormal = normal;")
        .replace("#include <color_fragment>", "diffuseColor.rgb = mix(uB0, uB1, clamp(vT * .55 + vTint * .34, 0., 1.)); vec3 gg = uGlowC * diffuseColor.rgb * uNight * exp(-distance(vW, uHeart.xz) * .5) * uHeart.y * .5;")
        .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += gg;");
    };
    const mesh = new THREE.Mesh(blade, mat);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    this.grass = mesh;
    this.group.add(mesh);

    // Wildflowers: five-petal discs on short stems, gathering in drifts.
    const fg = new THREE.InstancedBufferGeometry();
    const fp = [0, 0.02, 0];
    const fi = [];
    for (let i = 0; i < 10; i++) {
      const an = (i / 10) * Math.PI * 2;
      const r = i % 2 ? 0.45 : 1;
      fp.push(Math.cos(an) * r, i % 2 ? 0 : 0.25, Math.sin(an) * r);
      fi.push(0, 1 + ((i + 1) % 10), 1 + i);
    }
    fg.setAttribute("position", new THREE.Float32BufferAttribute(fp, 3));
    fg.setAttribute("normal", new THREE.Float32BufferAttribute(fp.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    fg.setIndex(fi);
    const fa = [];
    const fb = [];
    const fc = [];
    for (const t of tiles) {
      const drift = fbm2(t.x * 0.4 + 70, t.z * 0.4 + 70, 9);
      const n = drift > 0.52 ? 9 : drift > 0.42 ? 3 : 0;
      const col = new THREE.Color(this.look.flower[Math.floor(fbm2(t.x * 0.3 + 5, t.z * 0.3, 1) * 8.9) % 3]);
      for (let i = 0; i < n; i++) {
        const r = 0.3 + rng() * 0.48;
        const an = rng() * 6.28;
        fa.push(t.x + Math.cos(an) * r, t.z + Math.sin(an) * r, an, 0.12 + rng() * 0.14);
        fb.push(t.i, 0.045 + rng() * 0.03);
        fc.push(col.r, col.g, col.b);
      }
    }
    if (fa.length) {
      fg.setAttribute("aA", new THREE.InstancedBufferAttribute(new Float32Array(fa), 4));
      fg.setAttribute("aB", new THREE.InstancedBufferAttribute(new Float32Array(fb), 2));
      fg.setAttribute("aC", new THREE.InstancedBufferAttribute(new Float32Array(fc), 3));
      fg.instanceCount = fa.length / 4;
      const fm = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
      fm.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, u);
        s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>
          attribute vec3 aC; varying vec3 vC; varying float vR;
          ${field("vC = aC; vR = length(p.xz); float g = step(.02, h); vec3 q = p * aB.y * g; q.xz = mat2(c,-s,s,c) * q.xz; float sw = sin(uTime * 1.8 + aA.x * 2.) * .03; return q + vec3(aA.x + sw, d.x + h + .02, aA.y);")}`)
          .replace("#include <begin_vertex>", "vec3 transformed = place(position);");
        s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vC; varying float vR; uniform float uNight;")
          .replace("#include <normal_fragment_begin>", "vec3 normal = normalize(mat3(viewMatrix) * vec3(0., 1., 0.)); vec3 nonPerturbedNormal = normal;")
          .replace("#include <color_fragment>", "diffuseColor.rgb = mix(vec3(1.,.8,.3), vC, smoothstep(.2,.4,vR));")
          .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += diffuseColor.rgb * (.05 + uNight * .55);");
      };
      this.flowers = new THREE.Mesh(fg, fm);
      this.flowers.frustumCulled = false;
      this.group.add(this.flowers);
    }
  }

  #underside(tiles) {
    const { shapes, c0, c1 } = buildIsleRoot(this.look, tiles, this.world.seed);
    const g = mergeGeometries(shapes);
    const p = g.attributes.position;
    const col = new Float32Array(p.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const d = (fbm2(x * 0.9 + 20, y * 0.7 + z * 0.8 + 20, 4) - 0.5) * 0.9;
      p.setXYZ(i, x + d * 0.8, y, z + d * 0.8);
      c.copy(c0).lerp(c1, Math.min(1, -y / 6)).multiplyScalar(0.55 + 0.5 * fbm2(x + 30, y * 2 + 30, 2));
      col.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }));
    this.group.add(mesh);
  }

  #addProp(t) {
    const rng = makeRng(t.i * 31 + 7);
    const flock = t.ob === "tree" ? this.trees[Math.floor(rng() * 4)] : this.rocks[Math.floor(rng() * 2)];
    const item = flock.add();
    item.root.position.set(t.x + rng.range(-0.12, 0.12), 0, t.z + rng.range(-0.12, 0.12));
    item.root.rotation.y = rng() * 6.28;
    item.scale = rng.range(0.85, 1.15);
    item.root.scale.setScalar(item.scale);
    this.props.set(t.i, { item, flock, kind: t.ob, phase: rng() * 6 });
  }

  #landmarks() {
    const { world, look } = this;
    const H = world.heartTile;
    const tree = buildHeartTree(look);
    const mat = creatureMaterial({ instanced: false });
    this.solidMat = mat;
    this.heart = new THREE.Group();
    const add = (shape, shadow = true) => {
      const m = new THREE.Mesh(shape.g, mat);
      m.castShadow = shadow;
      m.receiveShadow = true;
      this.heart.add(m);
      return m;
    };
    add(tree.bark);
    add(tree.runes, false);
    this.crown = add(tree.crown);
    this.core = add(tree.heart, false);
    this.core.position.y = 1.25;
    this.heart.position.set(H.x, 0, H.z);
    // Leaf cards give the crown a soft, fluttering silhouette.
    const leaf = new THREE.InstancedBufferGeometry();
    leaf.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 0.5, 0.45, 0.08, 0, 1, 0, -0.5, 0.45, 0.08], 3));
    leaf.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    leaf.setIndex([0, 1, 2, 0, 2, 3]);
    const rng = makeRng(99);
    const n = 1500;
    const off = new Float32Array(n * 3);
    const nor = new Float32Array(n * 3);
    const src = tree.crown.g;
    for (let i = 0; i < n; i++) {
      const k = Math.floor(rng() * src.attributes.position.count);
      off.set([src.attributes.position.getX(k), src.attributes.position.getY(k), src.attributes.position.getZ(k)], i * 3);
      nor.set([src.attributes.normal.getX(k), src.attributes.normal.getY(k), src.attributes.normal.getZ(k)], i * 3);
    }
    leaf.setAttribute("aO", new THREE.InstancedBufferAttribute(off, 3));
    leaf.setAttribute("aN", new THREE.InstancedBufferAttribute(nor, 3));
    leaf.instanceCount = n;
    const lm = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    this.leafU = { uTime: shared.uTime, uNight: shared.uNight, uL0: { value: new THREE.Color(look.leaf[1]).lerp(new THREE.Color(look.heart[0]), 0.45) }, uL1: { value: new THREE.Color(look.heart[1]) }, uLife: { value: 1 } };
    lm.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.leafU);
      s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>
        attribute vec3 aO, aN; uniform float uTime, uLife; varying float vR; ${NOISE}`)
        .replace("#include <beginnormal_vertex>", "vec3 objectNormal = aN;")
        .replace("#include <begin_vertex>", `
          vR = hash(aO.xz * 37.); vec3 up = normalize(aN + vec3(0.,.25,0.)); vec3 si = normalize(cross(up, vec3(.3,.2,1.)));
          float fl = sin(uTime * (1.6 + vR) + aO.x * 4. + vR * 20.) * .28; vec3 fw = cross(si, up);
          float sz = (.16 + .13 * vR) * smoothstep(vR - .1, vR + .1, uLife * 1.2);
          vec3 transformed = aO + (si * position.x + normalize(up + fw * (fl + .5)) * position.y) * sz;
          transformed.x += sin(uTime * .8 + aO.y) * .03;`);
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vR; uniform vec3 uL0, uL1; uniform float uNight;")
        .replace("#include <color_fragment>", "diffuseColor.rgb = mix(uL0, uL1, vR * .8);")
        .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance += diffuseColor.rgb * (.03 + uNight * .3);");
    };
    const leaves = new THREE.Mesh(leaf, lm);
    leaves.frustumCulled = false;
    this.heart.add(leaves);
    this.heartLight = new THREE.PointLight(new THREE.Color(look.heart[0]), 0, 13, 1.6);
    this.heartLight.position.y = 1.7;
    this.heart.add(this.heartLight);
    this.group.add(this.heart);

    const rift = buildRift();
    this.rifts = world.island.gates.map((g) => {
      const t = world.tiles[g];
      const grp = new THREE.Group();
      const ring = new THREE.Mesh(rift.g, mat);
      ring.castShadow = true;
      const swirl = new THREE.Mesh(new THREE.CircleGeometry(0.74, 40), new THREE.ShaderMaterial({
        transparent: true, side: THREE.DoubleSide, depthWrite: false, uniforms: { uTime: shared.uTime, uOpen: { value: 0 } },
        vertexShader: "varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
        fragmentShader: `varying vec2 vP; uniform float uTime, uOpen; ${NOISE}
          void main(){ float r = length(vP) / .74; float a = atan(vP.y, vP.x); float n = fbm(vec2(a * 1.6 + r * 5. - uTime * 1.3, r * 4. + uTime * .6)); float n2 = fbm(vec2(cos(a), sin(a)) * r * 5. - uTime);
            vec3 c = mix(vec3(.05,.01,.03), vec3(1.,.28,.06), smoothstep(.42,.75,n) ); c += vec3(1.,.7,.3) * pow(r, 7.) * 1.2 * n2; c *= .35 + uOpen * 1.5;
            gl_FragColor = vec4(c, smoothstep(1., .9, r) * (.55 + .45 * uOpen)); }`,
      }));
      swirl.position.y = 0.92;
      grp.add(ring, swirl);
      const next = world.tiles[world.walk.next[g]] || world.heartTile;
      grp.position.set(t.x, 0, t.z);
      grp.rotation.y = Math.atan2(next.x - t.x, next.z - t.z);
      this.group.add(grp);
      return { grp, ring, swirl, tile: g, open: 0 };
    });
  }

  setMarks(fn) {
    for (let i = 0; i < this.N; i++) this.aInfo.array[i * 4 + 2] = fn ? fn(this.world.tiles[i]) : 0;
    this.aInfo.needsUpdate = true;
  }
  mark(i, value) {
    this.aInfo.array[i * 4 + 2] = value;
    this.aInfo.needsUpdate = true;
  }

  // Rebuild routes, neighbour shading and grass coverage after any board change.
  refresh() {
    const { world } = this;
    const { tiles, island } = world;
    const { next } = flowField(island);
    const mask = new Int32Array(this.N);
    const on = new Uint8Array(this.N);
    for (const g of island.gates) for (let i = g, n = 0; i >= 0 && n < 400; i = next[i], n++) {
      on[i] = 1;
      const to = next[i];
      if (to >= 0) mask[to] |= 1 << tiles[to].nb.indexOf(i);
    }
    this.pathTiles = on;
    for (const t of tiles) {
      const i = t.i;
      this.aFlow.setXYZ(i, mask[i], next[i] >= 0 ? t.nb.indexOf(next[i]) : -1, on[i]);
      this.aInfo.array[i * 4] = t.kind === "water" ? 1 : 0;
      this.aInfo.array[i * 4 + 1] = t.ley ? 1 : 0;
      this.aInfo.array[i * 4 + 3] = t.w || t.ob ? 1 : 0;
      this.data[i * 4 + 1] = t.kind === "water" || i === island.heart || on[i] ? 0 : t.w ? 0.55 : 1;
      let shore = 0;
      t.nb.forEach((n, k) => { if (n >= 0 && tiles[n].kind !== "water") shore |= 1 << k; });
      this.shore.setXY(i, shore, 0);
    }
    this.aFlow.needsUpdate = this.aInfo.needsUpdate = this.shore.needsUpdate = true;
    for (const [i, p] of this.props) if (!tiles[i].ob) p.dying ??= 0;
    this.moving = true;
  }

  update(dt, time) {
    const { tiles } = this.world;
    if (this.moving) {
      // Springy terraforming: tiles overshoot slightly and settle.
      let busy = false;
      const m = new THREE.Matrix4();
      let w = 0;
      for (let i = 0; i < this.N; i++) {
        const goal = this.targetY(tiles[i]);
        const d = goal - this.y[i];
        if (Math.abs(d) > 0.001 || Math.abs(this.vy[i]) > 0.001) {
          this.vy[i] += (d * 130 - this.vy[i] * 15) * Math.min(dt, 0.033);
          this.y[i] += this.vy[i] * Math.min(dt, 0.033);
          busy = true;
        } else this.y[i] = goal;
        const t = tiles[i];
        this.tilesMesh.setMatrixAt(i, m.makeTranslation(t.x, this.y[i], t.z));
        this.data[i * 4] = this.y[i];
        if (t.kind === "water") this.shore.setXY(w, this.shoreOf(t), 0), this.waterMesh.setMatrixAt(w++, m.makeTranslation(t.x, -0.13, t.z));
      }
      this.waterMesh.count = w;
      this.shore.needsUpdate = true;
      this.waterMesh.instanceMatrix.needsUpdate = true;
      this.tilesMesh.instanceMatrix.needsUpdate = true;
      this.tex.needsUpdate = true;
      for (const t of tiles)
        for (let k = 0; k < 6; k++) {
          const n = t.nb[k];
          const diff = n < 0 ? 0 : (this.y[n] - this.y[t.i]) / STEP_H;
          (k < 3 ? this.aoA : this.aoB).array[t.i * 3 + (k % 3)] = diff;
        }
      this.aoA.needsUpdate = this.aoB.needsUpdate = true;
      this.moving = busy;
      this.heart.position.y = this.y[this.world.island.heart];
      for (const r of this.rifts) r.grp.position.y = this.y[r.tile];
    }
    for (const [i, p] of this.props) {
      const r = p.item.root;
      r.position.y = this.y[i];
      if (p.kind === "tree") {
        r.rotation.x = Math.sin(time * 0.9 + p.phase) * 0.025;
        r.rotation.z = Math.cos(time * 0.7 + p.phase * 2) * 0.025;
      }
      if (p.dying !== undefined) {
        p.dying += dt * 2.4;
        r.scale.setScalar(p.item.scale * Math.max(0.01, 1 - p.dying * p.dying));
        r.rotation.z += p.dying * 0.6;
        if (p.dying >= 1) {
          p.flock.remove(p.item);
          this.props.delete(i);
        }
      }
    }
    for (const f of [...this.trees, ...this.rocks]) f.flush();
    const life = this.world.heart / this.world.heartMax;
    const beat = 1 + Math.pow(Math.max(0, Math.sin(time * (1.4 + (1 - life) * 2.4))), 8) * 0.14;
    this.core.scale.setScalar(beat);
    this.core.rotation.y = time * 0.5;
    this.leafU.uLife.value += (life - this.leafU.uLife.value) * Math.min(1, dt * 2);
    this.u.uHeart.value.y = 0.35 + 0.65 * life;
    this.heartLight.intensity = (1 + shared.uNight.value * 11) * beat * (0.35 + 0.65 * life);
    this.crown.rotation.z = Math.sin(time * 0.5) * 0.008;
    for (const r of this.rifts) {
      const want = this.world.phase === "night" ? 1 : 0.12;
      r.open += (want - r.open) * Math.min(1, dt * 1.5);
      r.swirl.material.uniforms.uOpen.value = r.open;
      r.ring.rotation.z = 0;
    }
  }
  shoreOf(t) {
    let s = 0;
    t.nb.forEach((n, k) => { if (n >= 0 && this.world.tiles[n].kind !== "water") s |= 1 << k; });
    return s;
  }
  dispose() {
    this.group.removeFromParent();
    this.group.traverse((o) => {
      o.geometry?.dispose();
      o.material?.dispose?.();
    });
    this.tex.dispose();
  }
}
