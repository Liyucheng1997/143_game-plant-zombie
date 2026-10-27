import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";

// Bloom for glowing effects plus a grading pass for per-level mood
// (tint, saturation, vignette, lightning flashes).

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTint: { value: new THREE.Color(1, 1, 1) },
    uSaturation: { value: 1 },
    uContrast: { value: 1 },
    uVignette: { value: 0.35 },
    uFlash: { value: 0 },
    uFlashColor: { value: new THREE.Color(1, 1, 1) },
    uAspect: { value: 1.6 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec3 uTint;
    uniform float uSaturation, uContrast, uVignette, uFlash, uAspect;
    uniform vec3 uFlashColor;
    varying vec2 vUv;
    void main() {
      vec4 src = texture2D(tDiffuse, vUv);
      vec3 c = src.rgb * uTint;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, uSaturation);
      c = (c - 0.18) * uContrast + 0.18;
      vec2 d = (vUv - 0.5) * vec2(uAspect, 1.0);
      float v = smoothstep(0.35, 1.05, length(d));
      c *= 1.0 - v * uVignette;
      c += uFlashColor * uFlash;
      gl_FragColor = vec4(max(c, 0.0), src.a);
    }
  `,
};

export class PostFX {
  constructor(renderer, scene, camera) {
    this.renderer = renderer;
    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(scene, camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.55, 0.45, 0.88);
    this.composer.addPass(this.bloom);
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);
    this.composer.addPass(new OutputPass());
    this.flash = 0;
    this.target = { tint: new THREE.Color(1, 1, 1), saturation: 1, contrast: 1, vignette: 0.35 };
  }

  setQuality(high) {
    this.bloom.enabled = high;
  }

  setSize(width, height, pixelRatio) {
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(width, height);
    this.grade.uniforms.uAspect.value = width / Math.max(1, height);
  }

  setMood({ tint = [1, 1, 1], saturation = 1, contrast = 1, vignette = 0.35 }, instant = false) {
    this.target.tint.setRGB(...tint);
    Object.assign(this.target, { saturation, contrast, vignette });
    if (instant) this.update(10);
  }

  lightning(strength = 0.9) {
    this.flash = Math.max(this.flash, strength);
  }

  update(dt) {
    const u = this.grade.uniforms;
    const k = 1 - Math.exp(-dt * 2.5);
    u.uTint.value.lerp(this.target.tint, k);
    u.uSaturation.value += (this.target.saturation - u.uSaturation.value) * k;
    u.uContrast.value += (this.target.contrast - u.uContrast.value) * k;
    u.uVignette.value += (this.target.vignette - u.uVignette.value) * k;
    this.flash = Math.max(0, this.flash - dt * 2.8);
    // Double-strike flicker for lightning.
    u.uFlash.value = this.flash > 0.5 ? this.flash * (0.75 + 0.25 * Math.sin(this.flash * 60)) : this.flash * 0.6;
  }

  render() {
    this.composer.render();
  }
}
