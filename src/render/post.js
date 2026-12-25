import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";

// Bloom, then a lens pass: miniature-style depth blur, grade, vignette, damage pulse.
const Lens = {
  uniforms: {
    tDiffuse: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uTilt: { value: 1 }, uFocus: { value: 0.5 }, uNight: { value: 0 },
    uSat: { value: 1.06 }, uHurt: { value: 0 }, uFlash: { value: 0 }, uSlow: { value: 0 }, uWave: { value: new THREE.Vector4(0, 0, 9, 0) },
  },
  vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
  fragmentShader: /* glsl */ `
    varying vec2 vUv; uniform sampler2D tDiffuse; uniform vec2 uRes; uniform float uTilt, uFocus, uSat, uHurt, uFlash, uSlow, uNight; uniform vec4 uWave;
    void main(){
      vec2 uv = vUv; float asp = uRes.x / uRes.y;
      vec2 wd = (uv - uWave.xy) * vec2(asp, 1.); float wl = length(wd);
      float ring = smoothstep(.09, 0., abs(wl - uWave.z)) * uWave.w; uv -= normalize(wd + 1e-5) * ring * .018;
      float blur = pow(smoothstep(.2, .62, abs(uv.y - uFocus)), 1.4) * uTilt * 2.8;
      vec3 c = texture2D(tDiffuse, uv).rgb;
      if (blur > .3) { vec3 s = c; float w = 1.;
        for (int i = 0; i < 14; i++) { float a = float(i) * 2.39996; float r = sqrt(float(i) + .5) / 3.8; vec3 t = texture2D(tDiffuse, uv + vec2(cos(a), sin(a)) * r * blur / uRes).rgb; t = min(t, vec3(4.)); s += t; w += 1.; } c = s / w; }
      float l = dot(c, vec3(.2126,.7152,.0722));
      c = mix(vec3(l), c, uSat * (1. - uSlow * .45));
      c = mix(c, c * vec3(.74,.9,1.22), uNight * .6 + uSlow * .4);
      float v = smoothstep(.45, 1.15, length((vUv - .5) * vec2(asp * .82, 1.12)) * 1.25);
      c *= 1. - v * mix(.32, .55, uNight);
      c = mix(c, vec3(1.,.12,.06) * (l + .15), v * uHurt);
      c += uFlash * vec3(.9,.95,1.);
      gl_FragColor = vec4(c, 1.);
    }`,
};

// Point lights close to a surface can reach radiance in the hundreds, which bloom
// would smear across the screen. Cap brightness by hue, and drop any NaN pixel.
const Limit = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: Lens.vertexShader,
  fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse;
    void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb; float m = max(c.r, max(c.g, c.b)); if (!(m >= 0.)) { c = vec3(0.); m = 0.; }
      gl_FragColor = vec4(m > 1.4 ? c * ((1.4 + (1. - exp(-(m - 1.4) * .5)) * .9) / m) : c, 1.); }`,
};

export class Post {
  constructor(renderer, scene, camera) {
    const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(renderer, target);
    this.render_ = new RenderPass(scene, camera);
    this.composer.addPass(this.render_);
    this.composer.addPass(new ShaderPass(Limit));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.42, 0.62, 0.92);
    this.composer.addPass(this.bloom);
    this.lens = new ShaderPass(Lens);
    this.composer.addPass(this.lens);
    this.composer.addPass(new OutputPass());
    this.u = this.lens.uniforms;
    this.hurt = this.flash = 0;
  }
  setScene(scene, camera) {
    this.render_.scene = scene;
    this.render_.camera = camera;
  }
  resize(w, h, dpr) {
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(w, h);
    this.u.uRes.value.set(w * dpr, h * dpr);
  }
  shock(x, y, power = 1) {
    this.u.uWave.value.set(x, y, 0, power);
  }
  update(dt, night, slow) {
    this.hurt = Math.max(0, this.hurt - dt * 1.4);
    this.flash = Math.max(0, this.flash - dt * 3);
    this.u.uHurt.value = this.hurt;
    this.u.uFlash.value = this.flash;
    this.u.uNight.value = night;
    this.u.uSlow.value += (slow - this.u.uSlow.value) * Math.min(1, dt * 4);
    this.bloom.strength = 0.24 + night * 0.24;
    this.bloom.threshold = 0.96 - night * 0.08;
    const w = this.u.uWave.value;
    if (w.w > 0) {
      w.z += dt * 1.5;
      w.w = Math.max(0, w.w - dt * 1.6);
    }
  }
}
