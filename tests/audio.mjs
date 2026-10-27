import { chromium } from "playwright";
import assert from "node:assert/strict";

// Smoke test for the synthesized soundtrack: every song layer, stinger and
// sound effect must produce audible output without throwing or clipping.
const browser = await chromium.launch({
  headless: true,
  ...(process.env.BROWSER_CHANNEL ? { channel: process.env.BROWSER_CHANNEL } : {}),
  args: ["--autoplay-policy=no-user-gesture-required", "--use-angle=swiftshader"],
});
const errors = [];
try {
  const page = await browser.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" || message.type() === "warning") errors.push(message.text());
  });
  // Test-only instrumentation, as in browser.mjs.
  await page.route("**/src/main.js*", async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()) + "\nwindow.testGame = { audio };" });
  });
  await page.goto(process.env.GAME_URL || "http://localhost:5173");
  await page.waitForFunction(() => Boolean(window.testGame));
  await page.mouse.click(5, 5);
  const levels = await page.evaluate(async () => {
    const audio = window.testGame.audio;
    audio.unlock();
    const analyser = audio.ctx.createAnalyser();
    analyser.fftSize = 2048;
    audio.master.connect(analyser);
    const buffer = new Float32Array(2048);
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const measure = async (ms) => {
      let peak = 0;
      let sum = 0;
      let n = 0;
      const end = performance.now() + ms;
      while (performance.now() < end) {
        analyser.getFloatTimeDomainData(buffer);
        for (const v of buffer) {
          peak = Math.max(peak, Math.abs(v));
          sum += v * v;
          n++;
        }
        await wait(40);
      }
      return { peak, rms: Math.sqrt(sum / n) };
    };
    const out = {};
    for (const song of ["menu", "battle", "storm"]) {
      audio.playMusic(song);
      for (const intensity of [0, 0.5, 1]) {
        audio.setIntensity(intensity);
        await wait(1200);
        out[`${song}@${intensity}`] = await measure(900);
      }
    }
    audio.stopMusic(0.05);
    await wait(500);
    const effects = ["shoot", "snowShoot", "lob", "hit", "iceHit", "melonHit", "metal", "cone", "zap", "explode", "fuse", "sunSpawn", "sun", "groan", "chomp", "gulp", "die", "limb", "armorOff", "slam", "heal", "mower", "plant", "dig", "upgrade", "spike", "click", "select", "invalid", "horn", "tick", "go", "star", "thunder"];
    for (const name of effects) {
      audio.last = {};
      audio.play(name, { x: 1 });
      out[`sfx:${name}`] = await measure(220);
    }
    for (const name of ["victory", "defeat", "levelStart"]) {
      audio.stinger(name);
      out[`stinger:${name}`] = await measure(1200);
    }
    return out;
  });
  for (const [name, { peak, rms }] of Object.entries(levels)) {
    assert.ok(rms > 0.001, `${name} is silent`);
    assert.ok(peak < 1, `${name} clips`);
  }
  assert.deepEqual(errors, []);
  console.log(`${Object.keys(levels).length} audio cues verified`);
} finally {
  await browser.close();
}
