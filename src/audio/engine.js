import { songs, stingers } from "./songs.js";

// Every sound is synthesized at runtime with Web Audio: no audio files to
// download, nothing to license, and pitch / pan variation for free.

const NOTE_INDEX = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export function noteToMidi(name) {
  const match = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  if (!match) return null;
  const accidental = match[2] === "#" ? 1 : match[2] === "b" ? -1 : 0;
  return 12 * (Number(match[3]) + 1) + NOTE_INDEX[match[1]] + accidental;
}
const midiToHz = (midi) => 440 * 2 ** ((midi - 69) / 12);

const CHORD_SHAPES = {
  "": [0, 4, 7],
  m: [0, 3, 7],
  7: [0, 4, 7, 10],
  m7: [0, 3, 7, 10],
  maj7: [0, 4, 7, 11],
  dim: [0, 3, 6],
  sus4: [0, 5, 7],
};
function parseChord(symbol, octave) {
  const match = /^([A-G][#b]?)(.*)$/.exec(symbol);
  const root = noteToMidi(match[1] + octave);
  return (CHORD_SHAPES[match[2]] ?? CHORD_SHAPES[""]).map((i) => root + i);
}

const bars = (text) => text.split("|").map((bar) => bar.trim().split(/\s+/));

// Flatten a song definition into per-step event lists (16th-note grid).
export function compileSong(def) {
  const stepsPerBar = 16;
  const total = def.bars * stepsPerBar;
  const steps = Array.from({ length: total }, () => []);
  const chordBars = bars(def.chords);
  const chordAt = (step) => {
    const bar = chordBars[Math.floor(step / stepsPerBar) % chordBars.length];
    const slot = Math.floor(((step % stepsPerBar) / stepsPerBar) * bar.length);
    return bar[slot];
  };
  for (const track of def.tracks) {
    const layer = track.layer ?? 0;
    const res = track.res ?? 2;
    const push = (step, inst, midi, dur, vel) =>
      steps[step].push({ inst, midi, dur, vel, layer });
    if (track.chordTrack) {
      for (let step = 0; step < total; step++) {
        const symbol = chordAt(step);
        if (step > 0 && chordAt(step - 1) === symbol && step % stepsPerBar) continue;
        let dur = 1;
        while (step + dur < total && chordAt(step + dur) === symbol && (step + dur) % stepsPerBar) dur++;
        for (const midi of parseChord(symbol, track.octave))
          push(step, track.inst, midi, dur, track.vel);
      }
    } else if (track.arp || track.bass) {
      const pattern = track.arp || track.bass;
      for (let step = 0; step < total; step += res) {
        const value = pattern[(step / res) % pattern.length];
        if (value == null) continue;
        const chord = parseChord(chordAt(step), track.octave);
        const midi = track.arp
          ? chord[value % chord.length] + 12 * Math.floor(value / chord.length)
          : chord[0] + value;
        push(step, track.inst, midi, res * (track.bass ? 1.8 : 1.4), track.vel);
      }
    } else if (track.notes) {
      const tokens = bars(track.notes).flat();
      const length = tokens.length;
      for (let i = 0; i < total / res; i++) {
        const token = tokens[i % length];
        const midi = noteToMidi(token);
        if (midi == null) continue;
        let dur = 1;
        while (tokens[(i + dur) % length] === "-" && dur < 16) dur++;
        push(i * res, track.inst, midi, dur * res, track.vel);
      }
    } else if (track.hits) {
      const tokens = bars(track.hits).map((bar) => bar.join("").split(""));
      for (let step = 0; step < total; step++) {
        const bar = tokens[Math.floor(step / stepsPerBar) % tokens.length];
        const hit = bar[step % stepsPerBar];
        if (hit && hit !== ".") push(step, "drum:" + hit, 0, 1, track.vel);
      }
    }
  }
  return { steps, total, stepDur: 60 / def.bpm / 4, swing: def.swing ?? 0 };
}

const SETTINGS_KEY = "garden-defense-settings-v1";
const defaults = { music: 0.6, sfx: 0.8, muted: false, quality: "auto" };
export function loadSettings() {
  try {
    const stored = JSON.parse(localStorage.getItem(SETTINGS_KEY));
    return { ...defaults, ...(stored && typeof stored === "object" ? stored : {}) };
  } catch {
    return { ...defaults };
  }
}
export function saveSettings(settings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Storage may be blocked; settings then last for this page only.
  }
}

// Minimum seconds between two plays of one sound, to keep big fights legible.
const THROTTLE = {
  shoot: 0.045, snowShoot: 0.05, lob: 0.08, hit: 0.03, iceHit: 0.04,
  melonHit: 0.06, metal: 0.05, cone: 0.05, zap: 0.08, explode: 0.1,
  airstrike: 0.3, sunSpawn: 0.15, sun: 0.04, groan: 1.1, chomp: 0.11,
  gulp: 0.15, die: 0.06, limb: 0.08, armorOff: 0.1, slam: 0.2, heal: 0.4,
  mower: 0.3, plant: 0.05, dig: 0.1, upgrade: 0.1, click: 0.03,
  select: 0.03, invalid: 0.15, horn: 1, tick: 0.2, go: 0.5, star: 0.1,
  thunder: 1, spike: 0.12, fuse: 0.3, splash: 0.05,
};

export class AudioEngine {
  constructor(settings) {
    this.settings = settings;
    this.ctx = null;
    this.last = {};
    this.song = null;
    this.wantedSong = null;
    this.intensity = 0;
    this.sunCombo = { time: -1, step: 0 };
  }

  unlock() {
    try {
      if (!this.ctx) {
        const Context = window.AudioContext || window.webkitAudioContext;
        if (!Context) return;
        this.ctx = new Context({ latencyHint: "interactive" });
        this.#buildGraph();
        this.timer = window.setInterval(() => this.#schedule(), 25);
      }
      if (this.ctx.state === "suspended") this.ctx.resume();
      if (this.wantedSong && !this.song) this.playMusic(this.wantedSong);
    } catch {
      this.ctx = null;
    }
  }

  #buildGraph() {
    const ctx = this.ctx;
    this.master = ctx.createGain();
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.2;
    this.master.connect(compressor).connect(ctx.destination);

    this.musicGain = ctx.createGain();
    this.musicFilter = ctx.createBiquadFilter();
    this.musicFilter.type = "lowpass";
    this.musicFilter.frequency.value = 18000;
    this.musicGain.connect(this.musicFilter).connect(this.master);
    this.sfxGain = ctx.createGain();
    this.sfxGain.connect(this.master);

    const reverb = ctx.createConvolver();
    reverb.buffer = this.#impulse(2.2);
    const reverbOut = ctx.createGain();
    reverbOut.gain.value = 0.5;
    reverb.connect(reverbOut).connect(this.master);
    this.musicSend = ctx.createGain();
    this.musicSend.gain.value = 0.32;
    this.musicFilter.connect(this.musicSend).connect(reverb);
    this.sfxSend = ctx.createGain();
    this.sfxSend.gain.value = 0.14;
    this.sfxGain.connect(this.sfxSend).connect(reverb);

    const length = ctx.sampleRate * 2;
    this.noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    this.applySettings();
  }

  #impulse(seconds) {
    const ctx = this.ctx;
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = buffer.getChannelData(channel);
      for (let i = 0; i < length; i++)
        data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3.2;
    }
    return buffer;
  }

  applySettings() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const muted = this.settings.muted;
    this.master.gain.setTargetAtTime(muted ? 0 : 1, now, 0.03);
    this.musicGain.gain.setTargetAtTime(this.settings.music * 0.8, now, 0.05);
    this.sfxGain.gain.setTargetAtTime(this.settings.sfx * 1.15, now, 0.05);
  }

  suspend(hidden) {
    if (!this.ctx) return;
    if (hidden) this.ctx.suspend();
    else this.ctx.resume();
  }

  // Muffle the soundtrack while the game is paused or a menu is open.
  setMuffled(muffled) {
    if (!this.ctx) return;
    this.musicFilter.frequency.setTargetAtTime(
      muffled ? 650 : 18000,
      this.ctx.currentTime,
      0.12,
    );
  }

  setIntensity(value) {
    this.intensity = Math.max(0, Math.min(1, value));
    if (!this.song) return;
    const now = this.ctx.currentTime;
    const [, one, two] = this.song.layers;
    const smooth = (a, b, v) => Math.max(0, Math.min(1, (v - a) / (b - a)));
    one.gain.setTargetAtTime(smooth(0.2, 0.45, this.intensity), now, 0.8);
    two.gain.setTargetAtTime(smooth(0.75, 0.95, this.intensity), now, 0.8);
  }

  playMusic(name) {
    this.wantedSong = name;
    if (!this.ctx || this.song?.name === name) return;
    this.stopMusic(0.6);
    const ctx = this.ctx;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, ctx.currentTime);
    out.gain.exponentialRampToValueAtTime(1, ctx.currentTime + 1.2);
    out.connect(this.musicGain);
    const layers = [0, 1, 2].map(() => {
      const gain = ctx.createGain();
      gain.connect(out);
      return gain;
    });
    this.song = {
      name,
      out,
      layers,
      data: compileSong(songs[name]),
      step: 0,
      next: ctx.currentTime + 0.15,
    };
    layers[1].gain.value = 0;
    layers[2].gain.value = 0;
    this.setIntensity(this.intensity);
  }

  stopMusic(fade = 0.5) {
    if (!this.song || !this.ctx) {
      this.song = null;
      return;
    }
    const { out } = this.song;
    const now = this.ctx.currentTime;
    out.gain.cancelScheduledValues(now);
    out.gain.setValueAtTime(Math.max(out.gain.value, 0.0001), now);
    out.gain.exponentialRampToValueAtTime(0.0001, now + fade);
    window.setTimeout(() => out.disconnect(), fade * 1000 + 600);
    this.song = null;
  }

  stinger(name) {
    if (!this.ctx) return;
    this.wantedSong = null;
    this.stopMusic(0.4);
    const def = stingers[name];
    const step = 60 / def.bpm / 2;
    const start = this.ctx.currentTime + 0.25;
    const out = this.ctx.createGain();
    out.gain.value = 1.3;
    out.connect(this.musicGain);
    for (const [inst, note, at, len] of def.notes)
      this.#instrument(inst, start + at * step, midiToHz(noteToMidi(note)), len * step, 0.22, out);
  }

  #schedule() {
    const song = this.song;
    if (!song || this.ctx.state !== "running") return;
    const horizon = this.ctx.currentTime + 0.12;
    const { steps, total, stepDur, swing } = song.data;
    if (song.next < this.ctx.currentTime - 0.2) song.next = this.ctx.currentTime + 0.05;
    while (song.next < horizon) {
      const offbeat = song.step % 4 === 2;
      const t = song.next + (offbeat ? swing * stepDur * 2 : 0);
      for (const event of steps[song.step]) {
        const dest = song.layers[event.layer];
        if (event.inst.startsWith("drum:"))
          this.#drum(event.inst[5], t, event.vel, dest);
        else
          this.#instrument(event.inst, t, midiToHz(event.midi), event.dur * stepDur, event.vel, dest);
      }
      song.next += stepDur;
      song.step = (song.step + 1) % total;
    }
  }

  // ---- synthesis primitives -------------------------------------------

  #env(gain, t, attack, peak, decay) {
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  #tone({ type = "sine", f, f2, t, a = 0.004, d = 0.2, v = 0.3, dest, detune = 0 }) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f, t);
    if (f2) osc.frequency.exponentialRampToValueAtTime(f2, t + a + d);
    osc.detune.value = detune;
    this.#env(gain, t, a, v, d);
    osc.connect(gain).connect(dest);
    osc.start(t);
    osc.stop(t + a + d + 0.05);
    osc.onended = () => gain.disconnect();
    return osc;
  }

  #noise({ t, d = 0.1, v = 0.3, type = "bandpass", f = 1000, f2, q = 1, a = 0.002, dest }) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(f, t);
    if (f2) filter.frequency.exponentialRampToValueAtTime(f2, t + a + d);
    filter.Q.value = q;
    const gain = ctx.createGain();
    this.#env(gain, t, a, v, d);
    src.connect(filter).connect(gain).connect(dest);
    src.start(t, Math.random() * 1.5);
    src.stop(t + a + d + 0.05);
    src.onended = () => gain.disconnect();
  }

  #out(x) {
    if (x == null || !this.ctx.createStereoPanner) return this.sfxGain;
    const pan = this.ctx.createStereoPanner();
    pan.pan.value = Math.max(-0.75, Math.min(0.75, x / 7.5));
    pan.connect(this.sfxGain);
    window.setTimeout(() => pan.disconnect(), 3000);
    return pan;
  }

  #instrument(name, t, f, d, v, dest) {
    const ctx = this.ctx;
    if (name === "marimba") {
      this.#tone({ f, t, d: 0.55, v, dest });
      this.#tone({ f: f * 4, t, d: 0.07, v: v * 0.22, dest });
      this.#tone({ type: "triangle", f: f * 2, t, d: 0.12, v: v * 0.15, dest });
    } else if (name === "celesta") {
      this.#tone({ f, t, d: Math.max(0.8, d), v, dest });
      this.#tone({ f: f * 2, t, d: 0.45, v: v * 0.3, dest });
      this.#tone({ f: f * 3.01, t, d: 0.18, v: v * 0.12, dest });
    } else if (name === "pizz" || name === "pluck") {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.value = f;
      filter.type = "lowpass";
      filter.Q.value = 2;
      filter.frequency.setValueAtTime(f * 7, t);
      filter.frequency.exponentialRampToValueAtTime(f * 1.6, t + 0.18);
      this.#env(gain, t, 0.004, v, name === "pizz" ? 0.32 : 0.22);
      osc.connect(filter).connect(gain).connect(dest);
      osc.start(t);
      osc.stop(t + 0.45);
      osc.onended = () => gain.disconnect();
    } else if (name === "bass") {
      this.#tone({ type: "triangle", f, t, a: 0.008, d: Math.min(d, 1.2), v, dest });
      this.#tone({ f: f / 2, t, a: 0.008, d: Math.min(d, 0.8), v: v * 0.5, dest });
    } else if (name === "reed" || name === "brass") {
      const osc = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = name === "reed" ? "square" : "sawtooth";
      osc.frequency.value = f;
      lfo.frequency.value = 5.2;
      lfoGain.gain.value = f * 0.006;
      lfo.connect(lfoGain).connect(osc.frequency);
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(name === "reed" ? 1700 : 500, t);
      if (name === "brass") filter.frequency.linearRampToValueAtTime(2200, t + 0.12);
      const end = t + Math.max(0.08, d * 0.92);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(v, t + 0.035);
      gain.gain.setValueAtTime(v, end);
      gain.gain.exponentialRampToValueAtTime(0.0001, end + 0.09);
      osc.connect(filter).connect(gain).connect(dest);
      osc.start(t);
      lfo.start(t);
      osc.stop(end + 0.12);
      lfo.stop(end + 0.12);
      osc.onended = () => gain.disconnect();
    } else if (name === "pad") {
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      filter.type = "lowpass";
      filter.frequency.value = 1200;
      const end = t + d;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(v, t + 0.28);
      gain.gain.setValueAtTime(v, end);
      gain.gain.exponentialRampToValueAtTime(0.0001, end + 0.55);
      filter.connect(gain).connect(dest);
      for (const detune of [-9, 9]) {
        const osc = ctx.createOscillator();
        osc.type = "sawtooth";
        osc.frequency.value = f;
        osc.detune.value = detune;
        osc.connect(filter);
        osc.start(t);
        osc.stop(end + 0.6);
      }
      window.setTimeout(() => gain.disconnect(), (end - ctx.currentTime + 1) * 1000);
    }
  }

  #drum(kind, t, v, dest) {
    if (kind === "k") {
      this.#tone({ f: 150, f2: 42, t, a: 0.002, d: 0.28, v: v * 0.9, dest });
      this.#noise({ t, d: 0.02, v: v * 0.15, f: 3000, dest });
    } else if (kind === "s") {
      this.#noise({ t, d: 0.16, v: v * 0.5, type: "highpass", f: 1400, dest });
      this.#tone({ type: "triangle", f: 200, f2: 150, t, d: 0.08, v: v * 0.35, dest });
    } else if (kind === "c") {
      for (const offset of [0, 0.012, 0.024])
        this.#noise({ t: t + offset, d: 0.08, v: v * 0.35, f: 1600, q: 2, dest });
    } else if (kind === "h") {
      this.#noise({ t, d: 0.035, v: v * 0.22, type: "highpass", f: 7500, dest });
    } else if (kind === "o") {
      this.#noise({ t, d: 0.2, v: v * 0.18, type: "highpass", f: 7000, dest });
    } else if (kind === "z") {
      this.#noise({ t, a: 0.012, d: 0.05, v: v * 0.14, f: 6500, q: 1.5, dest });
    } else if (kind === "t") {
      this.#tone({ f: 190, f2: 95, t, d: 0.22, v: v * 0.6, dest });
    }
  }

  // ---- sound effects ----------------------------------------------------

  play(name, options = {}) {
    if (!this.ctx || this.ctx.state !== "running" || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const gap = THROTTLE[name] ?? 0.05;
    if (now - (this.last[name] ?? -9) < gap) return;
    this.last[name] = now;
    try {
      this.#sfx(name, now + 0.005, options, this.#out(options.x));
    } catch (error) {
      // A failed effect must never interrupt the game loop.
      if (import.meta.env?.DEV) console.warn("sfx " + name, error);
    }
  }

  #sfx(name, t, o, out) {
    const r = (a, b) => a + Math.random() * (b - a);
    const tone = (opts) => this.#tone({ t, dest: out, ...opts });
    const noise = (opts) => this.#noise({ t, dest: out, ...opts });
    switch (name) {
      case "shoot":
        tone({ f: r(560, 640), f2: 180, d: 0.09, v: 0.22 });
        noise({ d: 0.03, v: 0.12, f: 2200, q: 0.8 });
        break;
      case "snowShoot":
        tone({ f: r(820, 900), f2: 300, d: 0.1, v: 0.16 });
        noise({ d: 0.12, v: 0.1, type: "highpass", f: 5000 });
        break;
      case "lob":
        noise({ a: 0.05, d: 0.25, v: 0.16, f: 500, f2: 1800, q: 1.4 });
        tone({ type: "triangle", f: 160, f2: 90, d: 0.14, v: 0.25 });
        break;
      case "hit":
        noise({ d: 0.07, v: 0.32, f: r(900, 1300), q: 1.2 });
        tone({ f: r(220, 260), f2: 90, d: 0.07, v: 0.25 });
        break;
      case "iceHit":
        noise({ d: 0.06, v: 0.2, f: 1500, q: 1 });
        tone({ type: "triangle", f: r(2400, 2800), d: 0.18, v: 0.11 });
        tone({ type: "triangle", f: r(3500, 3900), d: 0.12, v: 0.05 });
        break;
      case "melonHit":
        noise({ d: 0.22, v: 0.45, type: "lowpass", f: 1400, f2: 200, q: 0.7 });
        tone({ f: 110, f2: 45, d: 0.25, v: 0.45 });
        break;
      case "metal":
        for (const [f, v] of [[540, 0.09], [1235, 0.07], [2011, 0.05], [3110, 0.03]])
          tone({ type: "triangle", f: f * r(0.97, 1.03), d: r(0.2, 0.32), v });
        noise({ d: 0.04, v: 0.15, type: "highpass", f: 3000 });
        break;
      case "cone":
        tone({ type: "triangle", f: r(330, 380), f2: 210, d: 0.08, v: 0.22 });
        noise({ d: 0.05, v: 0.15, f: 700, q: 2 });
        break;
      case "zap": {
        noise({ d: 0.22, v: 0.25, type: "highpass", f: 2500 });
        const osc = tone({ type: "sawtooth", f: 110, d: 0.24, v: 0.12 });
        const lfo = this.ctx.createOscillator();
        const depth = this.ctx.createGain();
        lfo.type = "square";
        lfo.frequency.value = 37;
        depth.gain.value = 900;
        lfo.connect(depth).connect(osc.frequency);
        lfo.start(t);
        lfo.stop(t + 0.3);
        tone({ type: "square", f: r(1600, 2200), f2: 400, d: 0.12, v: 0.05 });
        break;
      }
      case "explode":
        tone({ f: 120, f2: 30, a: 0.005, d: 0.9, v: 0.8 });
        noise({ a: 0.005, d: 1.1, v: 0.7, type: "lowpass", f: 3200, f2: 120, q: 0.6 });
        noise({ d: 0.08, v: 0.4, type: "highpass", f: 2000 });
        break;
      case "airstrike":
        tone({ type: "sine", f: 2200, f2: 500, a: 0.02, d: 0.7, v: 0.1 });
        window.setTimeout(() => this.play("explode", o), 700);
        break;
      case "fuse":
        noise({ a: 0.05, d: 0.9, v: 0.12, type: "highpass", f: 4000, f2: 7000 });
        tone({ type: "square", f: 220, f2: 880, a: 0.02, d: 0.9, v: 0.05 });
        break;
      case "sunSpawn":
        tone({ f: 1320, d: 0.5, v: 0.05, a: 0.04 });
        tone({ f: 1980, d: 0.4, v: 0.03, a: 0.06 });
        break;
      case "sun": {
        const now = this.ctx.currentTime;
        const combo = this.sunCombo;
        combo.step = now - combo.time < 0.9 ? Math.min(combo.step + 1, 7) : 0;
        combo.time = now;
        const scale = [0, 2, 4, 7, 9, 12, 14, 16];
        const f = midiToHz(84 + scale[combo.step]);
        tone({ f, d: 0.35, v: 0.14 });
        tone({ f: f * 1.5, t: t + 0.06, d: 0.35, v: 0.09 });
        tone({ type: "triangle", f: f * 2, t: t + 0.06, d: 0.2, v: 0.04 });
        break;
      }
      case "groan": {
        const base = o.pitch ?? r(95, 130);
        const filter = this.ctx.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.setValueAtTime(r(500, 700), t);
        filter.frequency.linearRampToValueAtTime(r(300, 420), t + 1);
        filter.Q.value = 3;
        filter.connect(out);
        const osc = this.#tone({ type: "sawtooth", f: base * 1.15, f2: base * 0.82, t, a: 0.25, d: 0.8, v: 0.75, dest: filter });
        const lfo = this.ctx.createOscillator();
        const depth = this.ctx.createGain();
        lfo.frequency.value = r(5, 7);
        depth.gain.value = base * 0.05;
        lfo.connect(depth).connect(osc.frequency);
        lfo.start(t);
        lfo.stop(t + 1.1);
        break;
      }
      case "chomp":
        noise({ d: 0.06, v: 0.3, f: r(700, 1000), q: 2.5 });
        tone({ f: r(130, 160), f2: 70, d: 0.08, v: 0.25 });
        noise({ t: t + 0.07, d: 0.04, v: 0.12, f: 2500, q: 3 });
        break;
      case "gulp":
        tone({ f: 420, f2: 120, a: 0.01, d: 0.22, v: 0.3 });
        tone({ t: t + 0.18, f: 300, f2: 80, d: 0.2, v: 0.25 });
        break;
      case "die":
        tone({ f: 160, f2: 50, d: 0.25, v: 0.3 });
        noise({ d: 0.15, v: 0.2, type: "lowpass", f: 900 });
        break;
      case "limb":
        tone({ type: "triangle", f: 260, f2: 90, d: 0.1, v: 0.2 });
        noise({ d: 0.05, v: 0.15, f: 1200, q: 2 });
        break;
      case "armorOff":
        tone({ type: "triangle", f: 700, f2: 300, d: 0.25, v: 0.22 });
        tone({ t: t + 0.25, type: "triangle", f: 500, f2: 380, d: 0.15, v: 0.08 });
        break;
      case "slam":
        tone({ f: 80, f2: 28, d: 0.6, v: 0.7 });
        noise({ d: 0.4, v: 0.5, type: "lowpass", f: 600, f2: 100 });
        break;
      case "heal":
        for (let i = 0; i < 3; i++)
          tone({ t: t + i * 0.07, f: midiToHz(79 + i * 4), d: 0.25, v: 0.11 });
        break;
      case "mower": {
        const filter = this.ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 900;
        filter.connect(out);
        const osc = this.#tone({ type: "sawtooth", f: 55, f2: 95, t, a: 0.15, d: 2.2, v: 0.32, dest: filter });
        const lfo = this.ctx.createOscillator();
        const depth = this.ctx.createGain();
        lfo.frequency.value = 22;
        depth.gain.value = 18;
        lfo.connect(depth).connect(osc.frequency);
        lfo.start(t);
        lfo.stop(t + 2.4);
        noise({ a: 0.1, d: 2.1, v: 0.1, f: 1800, q: 0.6 });
        break;
      }
      case "plant":
        tone({ f: 190, f2: 70, d: 0.12, v: 0.42 });
        noise({ d: 0.12, v: 0.2, type: "lowpass", f: 1600, f2: 300 });
        tone({ t: t + 0.05, type: "triangle", f: 660, f2: 990, d: 0.08, v: 0.05 });
        break;
      case "dig":
        noise({ a: 0.02, d: 0.18, v: 0.3, f: 1100, f2: 600, q: 1.5 });
        noise({ t: t + 0.16, a: 0.01, d: 0.12, v: 0.2, f: 900, q: 1.5 });
        break;
      case "upgrade":
        for (let i = 0; i < 5; i++)
          tone({ t: t + i * 0.055, f: midiToHz(72 + [0, 4, 7, 12, 16][i]), d: 0.25, v: 0.09 });
        noise({ a: 0.1, d: 0.3, v: 0.05, type: "highpass", f: 6000 });
        break;
      case "spike":
        tone({ type: "triangle", f: r(1400, 1700), d: 0.06, v: 0.05 });
        noise({ d: 0.03, v: 0.08, type: "highpass", f: 4000 });
        break;
      case "splash":
        noise({ d: 0.05, v: 0.05, type: "highpass", f: 5000 });
        break;
      case "click":
        tone({ type: "triangle", f: 900, f2: 600, d: 0.04, v: 0.22 });
        break;
      case "select":
        tone({ type: "triangle", f: 660, d: 0.06, v: 0.15 });
        tone({ t: t + 0.045, type: "triangle", f: 990, d: 0.08, v: 0.08 });
        break;
      case "invalid":
        tone({ type: "square", f: 140, d: 0.12, v: 0.07 });
        tone({ t: t + 0.09, type: "square", f: 110, d: 0.14, v: 0.07 });
        break;
      case "horn": {
        // Brass swell announcing a wave.
        const filter = this.ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(300, t);
        filter.frequency.linearRampToValueAtTime(2400, t + 0.6);
        filter.frequency.linearRampToValueAtTime(800, t + 1.6);
        filter.connect(out);
        for (const midi of o.final ? [50, 57, 62, 65] : [50, 57, 62]) {
          for (const detune of [-8, 8]) {
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = "sawtooth";
            osc.frequency.value = midiToHz(midi);
            osc.detune.value = detune;
            gain.gain.setValueAtTime(0.0001, t);
            gain.gain.exponentialRampToValueAtTime(0.06, t + 0.35);
            gain.gain.setValueAtTime(0.06, t + 1.1);
            gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.7);
            osc.connect(gain).connect(filter);
            osc.start(t);
            osc.stop(t + 1.8);
          }
        }
        for (let i = 0; i < 6; i++) this.#drum("t", t + i * 0.07, 0.5, out);
        this.#drum("k", t + 0.45, 0.9, out);
        break;
      }
      case "tick":
        tone({ type: "triangle", f: 1100, d: 0.07, v: 0.14 });
        break;
      case "go":
        tone({ type: "triangle", f: 660, d: 0.15, v: 0.12 });
        tone({ type: "triangle", f: 990, t: t + 0.08, d: 0.3, v: 0.12 });
        this.#drum("k", t, 0.8, out);
        this.#drum("c", t + 0.08, 0.8, out);
        break;
      case "star":
        tone({ f: midiToHz(84 + (o.index ?? 0) * 4), d: 0.6, v: 0.14 });
        tone({ f: midiToHz(96 + (o.index ?? 0) * 4), d: 0.3, v: 0.05 });
        noise({ a: 0.05, d: 0.3, v: 0.05, type: "highpass", f: 7000 });
        break;
      case "thunder":
        noise({ a: 0.02, d: 2.4, v: 0.55, type: "lowpass", f: 900, f2: 60, q: 0.4 });
        tone({ f: 55, f2: 30, a: 0.05, d: 1.8, v: 0.4 });
        break;
      default:
        break;
    }
  }
}
