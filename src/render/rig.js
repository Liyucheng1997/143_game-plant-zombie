import * as THREE from "three";

// One material for every creature: vertex colours, per-vertex emissive / metal /
// roughness, a rim light, and per-instance status effects (flash, frost, char, fade).
export const shared = {
  uTime: { value: 0 },
  uNight: { value: 0 },
  uRim: { value: new THREE.Color(0.5, 0.7, 1) },
  uGlow: { value: 1 },
};

export function creatureMaterial({ instanced = true, side = THREE.DoubleSide } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, side });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", `#include <common>
        attribute vec3 aMat; varying vec3 vMat; varying vec4 vFx; varying vec3 vTint; varying vec3 vLocal;
        ${instanced ? "attribute vec4 aFx; attribute vec3 aTint;" : ""}`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vMat = aMat; vLocal = position;
        ${instanced ? "vFx = aFx; vTint = aTint;" : "vFx = vec4(0.0); vTint = vec3(1.0);"}`);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec3 vMat; varying vec4 vFx; varying vec3 vTint; varying vec3 vLocal;
        uniform float uNight, uGlow, uTime; uniform vec3 uRim;
        float h31(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        float dis = vFx.w;
        if (dis > 0.0 && h31(floor(vLocal * 34.0)) < dis) discard;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62,.86,1.0), vFx.y * .72);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.03,.025,.02), vFx.z * .8);`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(vMat.z, .18, vFx.y * .7);")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor = vMat.y * (1.0 - vFx.y * .6);")
      .replace("#include <emissivemap_fragment>", `
        vec3 base = vColor.rgb;
        totalEmissiveRadiance += base * vTint * vMat.x * (0.5 + uNight * 0.9) * uGlow * (1.0 - vFx.z);
        float fres = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 2.6);
        totalEmissiveRadiance += uRim * fres * (0.1 + 0.22 * uNight) * (1.0 - vFx.z * .7);
        totalEmissiveRadiance += vec3(1.0, .93, .8) * vFx.x * (.55 + fres);
        if (dis > 0.0) totalEmissiveRadiance += vec3(1.0,.45,.12) * smoothstep(dis + .12, dis, h31(floor(vLocal * 34.0))) * 1.6;`);
  };
  m.customProgramCacheKey = () => "creature" + instanced;
  return m;
}

// Model definition: { parts: { name: { shape, at:[x,y,z], parent, rot } }, scale }.
// Each part becomes one InstancedMesh; each creature owns a light Object3D skeleton.
export class Flock {
  constructor(scene, model, capacity, material, { shadow = true } = {}) {
    this.model = model;
    this.capacity = capacity;
    this.items = new Set();
    this.names = Object.keys(model.parts);
    this.fx = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.tint = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3).fill(1), 3).setUsage(THREE.DynamicDrawUsage);
    this.meshes = this.names.map((name) => {
      const part = model.parts[name];
      if (!part.shape) return null;
      const g = part.shape.g;
      g.setAttribute("aFx", this.fx);
      g.setAttribute("aTint", this.tint);
      const mesh = new THREE.InstancedMesh(g, material, capacity);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.castShadow = shadow;
      mesh.receiveShadow = true;
      mesh.count = 0;
      scene.add(mesh);
      return mesh;
    });
  }
  add() {
    const root = new THREE.Object3D();
    const p = {};
    for (const name of this.names) {
      const part = this.model.parts[name];
      const node = new THREE.Object3D();
      node.position.set(...(part.at || [0, 0, 0]));
      if (part.rot) node.rotation.set(...part.rot);
      node.userData.home = { p: node.position.clone(), r: node.rotation.clone() };
      (part.parent ? p[part.parent] : root).add(node);
      p[name] = node;
    }
    const item = { root, p, flash: 0, frost: 0, char: 0, fade: 0, tint: new THREE.Color(1, 1, 1), hidden: null };
    this.items.add(item);
    return item;
  }
  remove(item) {
    this.items.delete(item);
  }
  flush() {
    let i = 0;
    for (const item of this.items) {
      if (i >= this.capacity) break;
      if (!item.root.visible) continue;
      item.root.updateMatrixWorld(true);
      for (let k = 0; k < this.names.length; k++) {
        const mesh = this.meshes[k];
        if (!mesh) continue;
        const node = item.p[this.names[k]];
        if (node.visible) mesh.setMatrixAt(i, node.matrixWorld);
        else mesh.setMatrixAt(i, ZERO);
      }
      this.fx.setXYZW(i, item.flash, item.frost, item.char, item.fade);
      this.tint.setXYZ(i, item.tint.r, item.tint.g, item.tint.b);
      i++;
    }
    for (const mesh of this.meshes) {
      if (!mesh) continue;
      mesh.count = i;
      mesh.visible = i > 0;
      if (i) mesh.instanceMatrix.needsUpdate = true;
    }
    if (i) {
      this.fx.needsUpdate = true;
      this.tint.needsUpdate = true;
    }
  }
  dispose() {
    for (const mesh of this.meshes) {
      mesh?.removeFromParent();
      mesh?.dispose();
    }
    this.items.clear();
  }
}
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
export const home = (node) => {
  node.position.copy(node.userData.home.p);
  node.rotation.copy(node.userData.home.r);
  return node;
};
