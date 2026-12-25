import { home } from "./rig.js";

const { sin, cos, max, min, abs, PI } = Math;
const pulse = (t, k = 1) => max(0, 1 - t * k); // decays from 1 after an action
const blink = (t, seed) => { const c = (t * 0.31 + seed * 0.37) % 1; return c > 0.965 ? 0.1 : 1; };

// Every function poses one creature. `a` = seconds since last action,
// `t` = clock, `s` = per-creature phase, `w` / `f` = simulation state.
export const wardenPose = {
  thorn(p, { t, a, s }) {
    const k = pulse(a, 5);
    p.body.scale.set(1 + k * 0.06, 1 - k * 0.08 + sin(t * 2.2 + s) * 0.015, 1 + k * 0.06);
    p.body.rotation.z = sin(t * 1.4 + s) * 0.03;
    const ready = min(1, a * 1.8);
    p.string.position.z = -0.02 - ready * 0.24;
    p.arrow.position.z = 0.17 - ready * 0.24;
    p.arrow.visible = a > 0.16;
    home(p.bow).position.z += -k * 0.09;
    p.bow.rotation.x = -0.1 + k * 0.16;
    p.bow.scale.set(1 + (1 - ready) * 0.08, 1, 1);
  },
  dew(p, { t, a, s }) {
    const k = pulse(a, 0.9);
    const swing = sin(t * 9) * k * 0.55 + sin(t * 1.3 + s) * 0.08;
    p.bell1.rotation.set(sin(t * 8.2) * k * 0.4, 0, swing);
    p.bell2.rotation.z = -swing * 0.9;
    p.bell3.rotation.z = swing * 0.8;
    p.crook.rotation.set(sin(t * 1.1 + s) * 0.03 + k * 0.05, 0, sin(t * 0.9 + s) * 0.04);
    p.body.scale.set(1 + k * 0.05, 1 + sin(t * 1.7 + s) * 0.02 - k * 0.05, 1 + k * 0.05);
    p.evoB.rotation.y = t * 0.6;
  },
  tide(p, { t, a, s }) {
    const k = pulse(a, 3.2);
    const load = min(1, max(0, a - 0.55) * 1.6);
    p.body.scale.set(1 + load * 0.05 - k * 0.07, 1 - load * 0.04 + k * 0.06, 1 + load * 0.05 - k * 0.07);
    p.horn.scale.setScalar(1 + k * 0.35);
    p.horn.position.z = 0.33 - k * 0.1;
    p.horn.rotation.x = -0.22;
    p.pipes.rotation.x = -k * 0.14 + sin(t * 1.8 + s) * 0.02;
    p.pipes.scale.y = 1 + load * 0.07 + sin(t * 3 + s) * 0.015;
  },
  stone(p, { t, a, s, w }) {
    // Slam: arms are already coming down when the hit lands.
    const k = pulse(a, 2.2);
    const wind = min(1, max(0, a - 0.9) * 1.6) * (w.holding ? 1 : 0.15);
    const lift = wind * 1.5 - k * 0.55;
    p.armL.rotation.set(-lift, 0, sin(t * 1.2 + s) * 0.05 + wind * 0.2);
    p.armR.rotation.set(-lift, 0, -sin(t * 1.2 + s) * 0.05 - wind * 0.2);
    p.body.rotation.x = k * 0.16 - wind * 0.08;
    p.body.scale.y = 1 + sin(t * 1.3 + s) * 0.012 - k * 0.05;
  },
  cinder(p, { t, s, w }) {
    const f = (p.head.userData.f = (p.head.userData.f || 0) * 0.86 + (w.firing ? 0.14 : 0));
    p.head.rotation.set(-0.1 + sin(t * 1.4 + s) * 0.06 + f * 0.12, sin(t * 0.8 + s) * 0.16 * (1 - f), sin(t * 31) * 0.02 * f);
    p.jaw.rotation.x = 0.1 + f * 0.24 + sin(t * 2 + s) * 0.03;
    p.head.scale.setScalar(1 + f * 0.1 + sin(t * 40) * 0.012 * f);
    p.body.rotation.x = f * 0.07;
  },
  frost(p, { t, a, s }) {
    const k = pulse(a, 2);
    p.body.position.y = 0.52 + sin(t * 1.5 + s) * 0.06 + k * 0.1;
    p.body.rotation.y = t * 0.35 + (1 - (1 - k) ** 2) * -1.6;
    p.body.scale.setScalar(1 + k * 0.16);
    p.mid.rotation.y = -t * 0.6;
    p.mid.scale.setScalar(1 + k * 0.1);
    p.core.rotation.y = -p.body.rotation.y;
    p.orbit.rotation.y = -t * 1.1;
    p.orbit.scale.setScalar(1 + k * 0.6);
  },
  spore(p, { t, a, s }) {
    const k = pulse(a, 3.4);
    const load = min(1, max(0, a - 1.5) * 1.2);
    p.cap.scale.set(1 + load * 0.08 + k * 0.05, 1 - load * 0.2 + sin(k * PI) * 0.35, 1 + load * 0.08 + k * 0.05);
    p.cap.rotation.z = sin(t * 1.1 + s) * 0.04;
    p.body.scale.set(1 + k * 0.1, 1 - k * 0.14 + sin(t * 1.9 + s) * 0.015, 1 + k * 0.1);
  },
  volt(p, { t, a, s }) {
    const k = pulse(a, 3);
    const charge = min(1, a / 1.3);
    p.coil.scale.set(1, 1 + k * 0.08, 1 - k * 0.08);
    p.coil.rotation.set(-0.04 + k * 0.2, 0, sin(t * 1.3 + s) * 0.04);
    p.orb.scale.setScalar(0.65 + charge * 0.5 + sin(t * 23) * 0.06 * charge + k * 0.8);
    p.orb.rotation.set(t * 3, t * 2.1, 0);
    p.body.scale.y = 1 - k * 0.05;
  },
  gale(p, { t, a, s, dt }) {
    const k = pulse(a, 1.1);
    p.puff.userData.a = (p.puff.userData.a || 0) + dt * (0.5 + k * 13);
    p.puff.rotation.set(0, 0, p.puff.userData.a);
    p.puff.scale.setScalar(1 + k * 0.14);
    p.core.rotation.z = sin(t * 1.2 + s) * 0.08;
    p.body.rotation.set(-k * 0.12 + sin(t * 1.1 + s) * 0.04, 0, cos(t * 0.9 + s) * 0.05);
    p.ribbon.rotation.y = t * 1.6 + k * 5;
    p.evoA.rotation.y = -t * 0.8;
    p.evoB.rotation.y = t * (1.5 + k * 9);
  },
  dawn(p, { t, s, w }) {
    p.prism.rotation.y = t * (0.6 + w.heat * 6);
    p.prism.position.y = 1.16 + sin(t * 1.4 + s) * 0.03 + w.heat * 0.06;
    p.prism.scale.setScalar(1 + w.heat * 0.22);
    p.halo.rotation.z = -t * (0.4 + w.heat * 2.5);
    p.halo.scale.setScalar(1 + w.heat * 0.25);
    p.crown.scale.set(1 + w.heat * 0.12, 1 - w.heat * 0.05, 1 + w.heat * 0.12);
    p.evoA.rotation.y = t * 1.2;
    p.evoB.rotation.z = t * 0.3;
    p.body.scale.y = 1 + sin(t * 1.6 + s) * 0.012;
  },
};
export function blinkFace(p, t, s, sleepy) {
  if (p.face) p.face.scale.y = sleepy ? 0.35 : blink(t, s);
}

const biped = (p, walk, amp = 0.6) => {
  p.legL.rotation.x = sin(walk) * amp;
  p.legR.rotation.x = -sin(walk) * amp;
  p.legL.position.y = p.legL.userData.home.p.y + max(0, cos(walk)) * 0.07;
  p.legR.position.y = p.legR.userData.home.p.y + max(0, -cos(walk)) * 0.07;
  p.body.position.y = p.body.userData.home.p.y + abs(cos(walk)) * 0.045;
};
// `walk` advances with distance covered, so feet never skate; `hit` = attack pulse.
export const foePose = {
  scuttler(p, { walk, t, hit }) {
    const w = walk * 5;
    p.legsA.rotation.y = sin(w) * 0.32;
    p.legsB.rotation.y = -sin(w) * 0.32;
    p.legsA.position.y = max(0, cos(w)) * 0.05;
    p.legsB.position.y = max(0, -cos(w)) * 0.05;
    p.body.position.y = abs(sin(w)) * 0.03;
    p.body.rotation.z = sin(w) * 0.05;
    p.head.rotation.x = sin(t * 3) * 0.1 + hit * 0.6;
    p.head.position.z = 0.36 + hit * 0.12;
  },
  springer(p, { walk, hit }) {
    const c = (walk * 0.95) % 1; // one hop per ~1 unit
    const air = sin(min(1, c / 0.72) * PI);
    const squash = c > 0.72 ? sin(((c - 0.72) / 0.28) * PI) : 0;
    const lift = air * 0.42;
    p.foot.position.y = lift;
    p.coil.position.y = 0.06 + lift;
    const s = 1 + air * 0.25 - squash * 0.55;
    p.coil.scale.y = s;
    p.body.position.y = 0.06 + lift + 0.48 * s;
    p.body.rotation.x = air * 0.22 - squash * 0.15 + hit * 0.5;
  },
  kettle(p, { walk, t, hit }) {
    biped(p, walk * 4.4, 0.55);
    p.body.rotation.z = sin(walk * 4.4) * 0.09;
    p.lid.position.y = 0.62 + abs(sin(t * 13)) * 0.03 * (0.5 + sin(t * 1.7) * 0.5);
    p.lid.rotation.z = sin(t * 17) * 0.03;
    p.armL.rotation.x = -sin(walk * 4.4) * 0.5 - hit * 1.4;
    p.armR.rotation.x = sin(walk * 4.4) * 0.5 - hit * 1.4;
  },
  moth(p, { t, seed }) {
    const f = sin(t * 15 + seed);
    p.wingL.rotation.z = 0.25 + f * 0.7;
    p.wingR.rotation.z = -0.25 - f * 0.7;
    p.body.position.y = 1.35 + sin(t * 2.4 + seed) * 0.12 - f * 0.05;
    p.body.rotation.x = 0.1 + sin(t * 2.4 + seed) * 0.08;
  },
  saw(p, { walk, t, hit, attacking, dt }) {
    biped(p, walk * 4.2, 0.6);
    p.blade.rotation.x += dt * (attacking ? 34 : 7);
    p.arm.rotation.x = attacking ? -0.1 + sin(t * 21) * 0.05 + hit * 0.25 : -0.45 + sin(t * 2) * 0.05;
    p.body.rotation.z = sin(walk * 4.2) * 0.06 + (attacking ? sin(t * 43) * 0.012 : 0);
    p.body.rotation.x = attacking ? 0.16 : 0.03;
  },
  mender(p, { walk, t, cast }) {
    biped(p, walk * 4.6, 0.55);
    p.body.rotation.z = sin(walk * 4.6) * 0.05;
    p.umbrella.rotation.y = t * 0.7 + cast * 9;
    p.umbrella.position.y = 0.86 + cast * 0.16;
    p.umbrella.rotation.z = sin(t * 1.3) * 0.08;
  },
  brood(p, { walk, t }) {
    const w = walk * 5;
    p.legsA.rotation.x = sin(w) * 0.42;
    p.legsB.rotation.x = -sin(w) * 0.42;
    p.body.position.y = 0.26 + abs(cos(w)) * 0.04;
    p.body.rotation.z = sin(w) * 0.07 + sin(t * 19) * 0.012;
    p.lid.position.y = 0.84 + max(0, sin(t * 9)) * 0.05 * (sin(t * 1.3) > 0 ? 1 : 0.1);
    p.lid.rotation.z = sin(t * 11) * 0.04;
  },
  magnet(p, { walk, t }) {
    biped(p, walk * 4.4, 0.55);
    p.crown.position.y = 0.9 + sin(t * 2.2) * 0.06;
    p.crown.rotation.y = t * 0.9;
    p.ringA.scale.setScalar(0.8 + ((t * 0.8) % 1) * 0.9);
    p.ringA.rotation.set(sin(t) * 0.15, 0, cos(t * 1.2) * 0.15);
  },
  dredger(p, { walk, t, cast, rage }) {
    const w = walk * 2.6;
    p.legsA.rotation.y = sin(w) * 0.13;
    p.legsB.rotation.y = -sin(w) * 0.13;
    p.legsA.position.y = max(0, cos(w)) * 0.12;
    p.legsB.position.y = max(0, -cos(w)) * 0.12;
    const rear = cast > 0 ? sin((1 - cast) * PI) : 0;
    p.body.position.y = 0.72 + abs(sin(w)) * 0.05 + rear * 0.25 - (cast > 0 && cast < 0.3 ? 0.12 : 0);
    p.body.rotation.set(-rear * 0.2, 0, sin(w) * 0.025 + (rage ? sin(t * 37) * 0.008 : 0));
    p.clawL.rotation.set(-rear * 1.1 + sin(t * 1.4) * 0.08, sin(t * 0.9) * 0.12, 0);
    p.clawR.rotation.set(-rear * 1.1 - sin(t * 1.4) * 0.08, -sin(t * 0.9) * 0.12, 0);
  },
  bell(p, { t, cast }) {
    p.body.position.y = 1.25 + sin(t * 0.9) * 0.14;
    p.body.rotation.set(sin(t * 0.8) * 0.05 + sin(t * 9) * cast * 0.2, 0, cos(t * 0.7) * 0.06 + cos(t * 9) * cast * 0.24);
    p.eye.scale.setScalar(1 + cast * 0.35);
    p.handL.rotation.set(sin(t * 1.1) * 0.12, 0, 0.12 + sin(t * 1.4) * 0.1 + cast * 0.9);
    p.handR.rotation.set(-sin(t * 1.1) * 0.12, 0, -0.12 - sin(t * 1.3) * 0.1 - cast * 0.9);
    p.chimes.rotation.y = t * (0.5 + cast * 3);
  },
  sun(p, { t, cast, immune }) {
    const v = immune ? 3.2 : 1;
    p.body.position.y = 1.75 + sin(t * 0.8) * 0.12;
    p.body.rotation.y = 0;
    p.ringA.rotation.set(t * 0.55 * v, t * 0.3 * v, t * 0.4);
    p.ringB.rotation.set(-t * 0.4 * v, t * 0.45 * v, 0.6);
    p.ringC.rotation.set(sin(t * 0.3) * 0.35 + 0.15, sin(t * 0.23) * 0.4, t * 0.22 * v);
    p.spikes.rotation.z = -t * 0.18;
    p.spikes.scale.setScalar(1 + cast * 0.12);
    p.eye.scale.setScalar(1 + cast * 0.6);
  },
};
