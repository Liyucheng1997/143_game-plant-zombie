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

const SETTINGS_KEY = "skyroot-settings-v1";
const defaults = { music: 0.55, sfx: 0.75, muted: false, quality: "auto", shake: true, numbers: true, lens: true };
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
  thorn: 0.05, hit: 0.045, clank: 0.06, tide: 0.09, splash: 0.08, frost: 0.14, flame: 0.16, zap: 0.08, shock: 0.12, mortar: 0.1, puff: 0.09, gale: 0.25,
  smash: 0.14, rail: 0.12, thunder: 0.12, focus: 0.5, dew: 0.09, explode: 0.09, freeze: 0.1, shatter: 0.09, steam: 0.14, saw: 0.16, bite: 0.1, heal: 0.4,
  spawn: 0.3, break: 0.05, breakbig: 0.09, leak: 0.15, slam: 0.3, toll: 0.5, lance: 0.12, roar: 0.6, boss: 1, click: 0.03, select: 0.03, invalid: 0.15,
};

export class AudioEngine {
  constructor(settings) {
    this.settings = settings;
    this.ctx = null;
    this.last = {};
    this.song = null;
    this.wantedSong = null;
    this.intensity = 0;
    this.dewCombo = { time: -1, step: 0 };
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
    pan.pan.value = Math.max(-0.75, Math.min(0.75, x / 15));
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
    const chime = (list, gap, v, d = 0.4, octave = 1) =>
      list.forEach((m, i) => {
        tone({ t: t + i * gap, f: midiToHz(m) * octave, d, v });
        tone({ t: t + i * gap, f: midiToHz(m) * octave * 2.01, d: d * 0.5, v: v * 0.3 });
      });
    switch (name) {
      // Wardens
      case "thorn":
        tone({ type: "triangle", f: r(520, 640), f2: 210, d: 0.07, v: 0.13 });
        noise({ d: 0.05, v: 0.09, f: 3400, f2: 1500, q: 1.2 });
        break;
      case "rail":
        tone({ type: "sawtooth", f: 420, f2: 70, d: 0.2, v: 0.12 });
        noise({ d: 0.22, v: 0.2, f: 2600, f2: 400, q: 0.8 });
        break;
      case "dew": {
        const now = this.ctx.currentTime;
        const c = this.dewCombo;
        c.step = now - c.time < 1.2 ? (c.step + 1) % 6 : 0;
        c.time = now;
        chime([[74, 81], [77, 84], [79, 86], [81, 89], [84, 91], [86, 93]][c.step], 0.09, 0.075, 0.9);
        break;
      }
      case "tide":
        tone({ f: r(210, 250), f2: 520, a: 0.012, d: 0.12, v: 0.15 });
        noise({ d: 0.1, v: 0.07, f: 1200, f2: 2600, q: 1.4 });
        break;
      case "splash":
        noise({ d: 0.2, v: 0.15, f: 2400, f2: 600, q: 0.7 });
        tone({ f: r(500, 760), f2: 1100, d: 0.05, v: 0.05 });
        break;
      case "smash":
        tone({ f: 105, f2: 38, d: 0.28, v: 0.42 });
        noise({ d: 0.2, v: 0.24, type: "lowpass", f: 900, f2: 160 });
        break;
      case "frost":
        for (let i = 0; i < 4; i++) tone({ t: t + i * 0.035, type: "triangle", f: r(1900, 3600), d: 0.3, v: 0.028 });
        noise({ a: 0.04, d: 0.32, v: 0.05, type: "highpass", f: 5200 });
        break;
      case "flame":
        noise({ a: 0.06, d: 0.3, v: 0.12, type: "lowpass", f: r(700, 1000), f2: 300, q: 0.6 });
        noise({ a: 0.03, d: 0.16, v: 0.03, f: 3600, q: 1 });
        break;
      case "zap":
      case "shock": {
        noise({ d: 0.14, v: 0.12, type: "highpass", f: 3000 });
        const osc = tone({ type: "sawtooth", f: name === "shock" ? 170 : 120, d: 0.16, v: 0.07 });
        const lfo = this.ctx.createOscillator();
        const depth = this.ctx.createGain();
        lfo.type = "square";
        lfo.frequency.value = r(38, 60);
        depth.gain.value = 800;
        lfo.connect(depth).connect(osc.frequency);
        lfo.start(t);
        lfo.stop(t + 0.25);
        if (name === "shock") tone({ f: 1760, f2: 440, d: 0.18, v: 0.06 });
        break;
      }
      case "thunder":
        noise({ d: 0.05, v: 0.35, type: "highpass", f: 1600 });
        noise({ a: 0.01, d: 0.9, v: 0.3, type: "lowpass", f: 1200, f2: 80, q: 0.5 });
        tone({ f: 70, f2: 32, d: 0.6, v: 0.3 });
        break;
      case "mortar":
        tone({ f: 190, f2: 74, d: 0.16, v: 0.32 });
        noise({ d: 0.12, v: 0.12, f: 520, q: 1 });
        break;
      case "puff":
        noise({ a: 0.02, d: 0.34, v: 0.18, type: "lowpass", f: 1100, f2: 240, q: 0.6 });
        break;
      case "gale":
        noise({ a: 0.12, d: 0.55, v: 0.17, f: 420, f2: 1700, q: 1.6 });
        break;
      case "focus":
        tone({ f: 660, f2: 1320, a: 0.12, d: 0.4, v: 0.035 });
        break;
      // Reactions
      case "freeze":
        chime([93, 98, 101], 0.03, 0.05, 0.3);
        noise({ d: 0.08, v: 0.1, type: "highpass", f: 4200 });
        break;
      case "shatter":
        noise({ d: 0.18, v: 0.26, type: "highpass", f: 2600 });
        for (let i = 0; i < 6; i++) tone({ t: t + r(0, 0.12), type: "triangle", f: r(2100, 5200), d: r(0.08, 0.22), v: 0.045 });
        break;
      case "steam":
        noise({ a: 0.03, d: 0.4, v: 0.13, type: "highpass", f: 2800, f2: 5600 });
        break;
      case "explode":
        tone({ f: 130, f2: 34, a: 0.004, d: 0.5, v: 0.5 });
        noise({ a: 0.004, d: 0.6, v: 0.4, type: "lowpass", f: 2600, f2: 140, q: 0.6 });
        break;
      // Rusttide
      case "hit":
        noise({ d: 0.05, v: 0.13, f: r(1100, 1700), q: 1.3 });
        tone({ type: "triangle", f: r(300, 380), f2: 150, d: 0.05, v: 0.09 });
        break;
      case "clank":
        for (const [f, v] of [[610, 0.055], [1390, 0.045], [2270, 0.03]]) tone({ type: "triangle", f: f * r(0.94, 1.06), d: r(0.14, 0.24), v });
        noise({ d: 0.03, v: 0.09, type: "highpass", f: 3200 });
        break;
      case "spawn":
        tone({ type: "sawtooth", f: 85, f2: 140, a: 0.08, d: 0.28, v: 0.045 });
        for (let i = 0; i < 3; i++) noise({ t: t + i * 0.06, d: 0.02, v: 0.09, f: 2600, q: 4 });
        break;
      case "saw": {
        const osc = tone({ type: "sawtooth", f: r(330, 400), d: 0.17, v: 0.055 });
        osc.detune.value = r(-40, 40);
        noise({ d: 0.16, v: 0.12, f: 3200, q: 2.4 });
        break;
      }
      case "bite":
        noise({ d: 0.05, v: 0.15, f: 1300, q: 2 });
        tone({ type: "square", f: 170, f2: 90, d: 0.06, v: 0.05 });
        break;
      case "break":
        noise({ d: 0.12, v: 0.18, f: 1800, f2: 500, q: 0.9 });
        for (let i = 0; i < 3; i++) tone({ t: t + i * 0.045, type: "triangle", f: r(700, 1900), d: 0.1, v: 0.05 });
        break;
      case "breakbig":
        tone({ f: 120, f2: 44, d: 0.32, v: 0.32 });
        noise({ d: 0.3, v: 0.25, type: "lowpass", f: 1800, f2: 260 });
        for (let i = 0; i < 5; i++) tone({ t: t + i * 0.06, type: "triangle", f: r(400, 1500), d: 0.16, v: 0.055 });
        break;
      case "heal":
        chime([76, 80, 83], 0.07, 0.05, 0.3);
        break;
      case "leak":
        tone({ f: 220, f2: 55, a: 0.01, d: 0.7, v: 0.45 });
        chime([62, 61], 0.16, 0.12, 0.6);
        break;
      case "slam":
        tone({ f: 88, f2: 26, d: 0.8, v: 0.75 });
        noise({ d: 0.55, v: 0.45, type: "lowpass", f: 700, f2: 90 });
        break;
      case "toll":
        for (const [k, v, d] of [[1, 0.2, 3], [2.02, 0.11, 2.2], [2.76, 0.09, 1.7], [4.1, 0.05, 1.1], [5.4, 0.035, 0.7]]) tone({ f: 98 * k, a: 0.006, d, v });
        break;
      case "lance":
        tone({ type: "sawtooth", f: 1500, f2: 130, d: 0.42, v: 0.13 });
        noise({ d: 0.4, v: 0.26, f: 2400, f2: 300, q: 0.7 });
        break;
      case "roar": {
        const filter = this.ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(300, t);
        filter.frequency.linearRampToValueAtTime(1700, t + 0.3);
        filter.frequency.linearRampToValueAtTime(220, t + 1.2);
        filter.connect(out);
        for (const f of [58, 61, 87]) this.#tone({ type: "sawtooth", f, f2: f * 0.7, t, a: 0.12, d: 1.2, v: 0.16, dest: filter });
        noise({ a: 0.1, d: 0.9, v: 0.15, f: 500, q: 0.8 });
        break;
      }
      case "boss":
      case "nightfall": {
        const filter = this.ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(240, t);
        filter.frequency.linearRampToValueAtTime(2000, t + 0.7);
        filter.frequency.linearRampToValueAtTime(400, t + 2);
        filter.connect(out);
        for (const m of name === "boss" ? [36, 43, 48, 51, 54] : [38, 45, 50, 57]) this.#tone({ type: "sawtooth", f: midiToHz(m), t, a: 0.5, d: 1.5, v: 0.07, dest: filter });
        this.#drum("k", t + 0.02, 0.9, out);
        this.#drum("t", t + 0.5, 0.7, out);
        this.#drum("t", t + 0.72, 0.8, out);
        this.#drum("k", t + 0.95, 1, out);
        break;
      }
      case "bossdie":
        tone({ f: 100, f2: 24, d: 1.8, v: 0.7 });
        noise({ a: 0.01, d: 1.8, v: 0.45, type: "lowpass", f: 2400, f2: 80 });
        chime([62, 69, 74, 78, 81], 0.16, 0.07, 1.2);
        break;
      // Garden
      case "plant":
        tone({ f: 170, f2: 80, d: 0.12, v: 0.28 });
        noise({ d: 0.12, v: 0.13, type: "lowpass", f: 1500, f2: 300 });
        chime([79, 86], 0.06, 0.05, 0.3);
        break;
      case "dig":
        noise({ a: 0.02, d: 0.18, v: 0.22, f: 1000, f2: 520, q: 1.4 });
        noise({ t: t + 0.13, a: 0.01, d: 0.12, v: 0.14, f: 800, q: 1.4 });
        break;
      case "terra":
        tone({ f: 60, f2: 96, a: 0.05, d: 0.36, v: 0.36 });
        noise({ a: 0.05, d: 0.36, v: 0.24, type: "lowpass", f: 420, f2: 800 });
        break;
      case "upgrade":
        chime([69, 74, 78, 81], 0.06, 0.075, 0.4);
        break;
      case "evolve":
        chime([62, 69, 74, 78, 81, 86, 90], 0.07, 0.075, 0.8);
        noise({ a: 0.3, d: 0.6, v: 0.05, type: "highpass", f: 6000 });
        break;
      case "fall":
        tone({ type: "triangle", f: 420, f2: 110, d: 0.5, v: 0.15 });
        noise({ d: 0.24, v: 0.16, type: "lowpass", f: 900, f2: 200 });
        break;
      // Night songs
      case "starfall":
        tone({ f: 2400, f2: 330, a: 0.03, d: 0.85, v: 0.09 });
        noise({ a: 0.4, d: 0.5, v: 0.11, f: 900, f2: 3600, q: 0.8 });
        break;
      case "starhit":
        tone({ f: 110, f2: 28, d: 1, v: 0.7 });
        noise({ d: 1, v: 0.45, type: "lowpass", f: 3200, f2: 110 });
        chime([86, 93, 98], 0.05, 0.05, 0.9);
        break;
      case "rainsong":
        noise({ a: 0.8, d: 4, v: 0.1, type: "highpass", f: 2600, q: 0.4 });
        chime([74, 77, 81, 86], 0.14, 0.05, 1);
        break;
      case "lull":
        for (const m of [50, 57, 62, 65, 69]) tone({ f: midiToHz(m) * 1.03, f2: midiToHz(m) * 0.97, a: 0.3, d: 2.4, v: 0.06 });
        break;
      case "relic":
        chime([74, 81, 86, 89, 93], 0.075, 0.075, 1.1);
        break;
      case "star":
        chime([81 + (o.index ?? 0) * 4, 88 + (o.index ?? 0) * 4], 0.05, 0.1, 0.8);
        break;
      // Interface
      case "click":
        tone({ type: "triangle", f: 820, f2: 560, d: 0.04, v: 0.12 });
        break;
      case "select":
        tone({ type: "triangle", f: 590, d: 0.06, v: 0.1 });
        tone({ t: t + 0.045, type: "triangle", f: 880, d: 0.09, v: 0.06 });
        break;
      case "invalid":
        tone({ type: "triangle", f: 196, d: 0.1, v: 0.1 });
        tone({ t: t + 0.08, type: "triangle", f: 156, d: 0.14, v: 0.1 });
        break;
      default:
        if (import.meta.env?.DEV) console.warn("unknown sfx " + name);
    }
  }
}
