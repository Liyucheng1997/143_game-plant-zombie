import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { openGame } from "./launch.mjs";

// Every song layer, stinger and effect must be audible, unclipped and error-free.
const source = await fs.readFile(new URL("../src/audio/engine.js", import.meta.url), "utf8");
const names = [...source.slice(source.indexOf("#sfx(name, t, o, out) {")).matchAll(/case "([a-zA-Z]+)":/g)].map((m) => m[1]);
const used = new Set();
for (const file of ["render/stage.js", "main.js"]) {
  const text = await fs.readFile(new URL("../src/" + file, import.meta.url), "utf8");
  for (const line of text.split("\n")) if (/this\.sound\(|audio\.play\(/.test(line)) for (const m of line.slice(line.search(/this\.sound\(|audio\.play\(/)).split(/, (?:x|b\.x|e\.|w\.|tile\.|H\.|f\.|\{)/)[0].matchAll(/"([a-zA-Z]+)"/g)) used.add(m[1]);
}
for (const n of used) if (!["star", "rain", "shock"].includes(n)) assert.ok(names.includes(n), `sound "${n}" is played but not defined`);

const { browser, page, errors } = await openGame({ width: 640, height: 400 });
await page.mouse.click(5, 5);
const levels = await page.evaluate(async (names) => {
  const { audio, stop } = window.skyroot;
  stop();
  audio.unlock();
  const analyser = audio.ctx.createAnalyser();
  analyser.fftSize = 2048;
  audio.master.connect(analyser);
  const buffer = new Float32Array(2048);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const measure = async (ms) => {
    let peak = 0;
    const end = performance.now() + ms;
    while (performance.now() < end) {
      analyser.getFloatTimeDomainData(buffer);
      for (const v of buffer) peak = Math.max(peak, Math.abs(v));
      await wait(25);
    }
    return +peak.toFixed(3);
  };
  const out = {};
  for (const song of ["title", "day", "night", "boss"]) {
    audio.playMusic(song);
    audio.setIntensity(1);
    await wait(900);
    out["song:" + song] = await measure(1600);
  }
  for (const s of ["victory", "defeat"]) { audio.stinger(s); out["stinger:" + s] = await measure(900); }
  audio.stopMusic(0.05);
  await wait(1500);
  for (const n of names) { audio.play(n, { x: 0 }); out[n] = await measure(260); await wait(60); }
  return out;
}, names);
await browser.close();
for (const [name, peak] of Object.entries(levels)) assert.ok(peak > 0.004 && peak < 1.6, `${name} peak ${peak}`);
assert.deepEqual(errors, []);
console.log(`ok   ${names.length} effects, 4 songs, 2 stingers; loudest ${Object.entries(levels).sort((a, b) => b[1] - a[1])[0].join(" ")}`);
