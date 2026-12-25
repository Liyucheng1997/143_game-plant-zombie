import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { openGame } from "./launch.mjs";

await fs.mkdir("test-results", { recursive: true });
const all = { moss: 3, tide: 3, frost: 3, ember: 3, star: 3 };
// Screen position of the nearest legal tile to (x, z) for a warden.
const spot = (page, kind, x, z) => page.evaluate(({ kind, x, z }) => {
  const { game, stage } = window.skyroot;
  const t = game.world.tiles.filter((t) => game.world.canPlace(kind, t).ok).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
  return { ...stage.project(t.x, stage.terrain.y[t.i], t.z), i: t.i };
}, { kind, x, z });

const suites = {
  // Real clicks and keys through one whole night.
  async play() {
    const { browser, page, errors } = await openGame();
    assert.equal(await page.locator(".isle:not(:disabled)").count(), 1);
    await page.click('[data-isle="moss"]');
    await page.waitForSelector(".guide");
    await page.waitForTimeout(1200); // camera settles
    let at = await spot(page, "thorn", 2, 2);
    await page.click('[data-kind="thorn"]');
    await page.mouse.click(at.x, at.y);
    assert.equal(await page.evaluate(() => window.skyroot.game.world.wardens[0]?.kind), "thorn");
    await page.keyboard.press("Escape");
    // Drag a seed from the tray onto the island.
    at = await spot(page, "dew", -6, 3);
    const card = await page.locator('[data-kind="dew"]').boundingBox();
    await page.mouse.move(card.x + 30, card.y + 40);
    await page.mouse.down();
    await page.mouse.move(at.x, at.y, { steps: 8 });
    await page.mouse.up();
    assert.deepEqual(await page.evaluate(() => window.skyroot.game.world.wardens.map((w) => w.kind)), ["thorn", "dew"]);
    // Terraform with the keyboard shortcut.
    const tile = await page.evaluate(() => { const { game, stage } = window.skyroot; const t = game.world.tiles.find((t) => game.world.canTerraform(t, 1).ok && t.z > 0 && t.x > -4 && t.x < 4 && !t.ob); return { ...stage.project(t.x, stage.terrain.y[t.i], t.z), i: t.i, h: t.h }; });
    await page.keyboard.press("r");
    await page.mouse.click(tile.x, tile.y);
    assert.equal(await page.evaluate((i) => window.skyroot.game.world.tiles[i].h, tile.i), tile.h + 1);
    await page.keyboard.press("Escape");
    // Select, upgrade and read the panel.
    await page.evaluate(() => { window.skyroot.game.world.dew = 500; });
    const unit = await page.evaluate(() => { const { game, stage } = window.skyroot; const w = game.world.wardens[0]; return stage.project(w.x, stage.terrain.y[w.tile] + 0.6, w.z); });
    await page.mouse.click(unit.x, unit.y);
    await page.click(".sel [data-up]");
    assert.equal(await page.evaluate(() => window.skyroot.game.world.wardens[0].level), 2);
    assert.equal(await page.locator(".sel [data-up]").count(), 2, "two evolutions offered");
    await page.keyboard.press("Escape");
    // Night, spell, pause.
    await page.click(".go");
    await page.waitForFunction(() => window.skyroot.game.world.foes.length > 1);
    await page.keyboard.press("z");
    const foe = await page.evaluate(() => { const { game, stage } = window.skyroot; const f = game.world.foes[0]; return stage.project(f.x, f.y, f.z); });
    await page.mouse.click(foe.x, foe.y);
    assert.ok(await page.evaluate(() => window.skyroot.game.world.spells.star > 25));
    await page.keyboard.press("Space");
    const t0 = await page.evaluate(() => window.skyroot.game.world.nightTime);
    await page.waitForTimeout(250);
    assert.equal(await page.evaluate(() => window.skyroot.game.world.nightTime), t0, "paused");
    await page.keyboard.press("Space");
    await page.screenshot({ path: "test-results/night.png" });
    await page.evaluate(() => { const w = window.skyroot.game.world; for (let i = 0; i < 9000 && w.phase === "night"; i++) w.step(1 / 60); });
    await page.waitForSelector(".gift");
    assert.equal(await page.locator(".gift").count(), 3);
    await page.locator(".gift").first().click();
    assert.deepEqual(await page.evaluate(() => [window.skyroot.game.world.phase, window.skyroot.game.world.night, window.skyroot.game.world.relics.length]), ["day", 2, 1]);
    await page.waitForSelector(".relics button", { timeout: 2000 }); // drawn on the next frame
    await browser.close();
    assert.deepEqual(errors, []);
  },
  // Win, unlock, persistence, loss, menus.
  async flow() {
    const { browser, page, errors } = await openGame();
    await page.click('[data-diff] [data-v="gentle"]');
    await page.click('[data-isle="moss"]');
    await page.evaluate(() => { const w = window.skyroot.game.world; w.night = w.def.nights; w.plan = [{ t: 0, type: "scuttler", gate: 0 }]; w.startNight(); w.step(1 / 60); w.foes.forEach((f) => w.damage(f, 1e6, "light", null)); });
    await page.waitForSelector("[data-next]", { timeout: 8000 });
    assert.equal(await page.locator(".unlock img").count(), 2);
    assert.equal(await page.locator(".result-stars i").count(), 3);
    await page.reload();
    await page.waitForFunction(() => window.ready === true);
    assert.equal(await page.locator(".isle:not(:disabled)").count(), 2, "progress survives reload");
    assert.equal(await page.locator('[data-diff] [data-v="gentle"]').getAttribute("aria-pressed"), "true");
    await page.click("[data-codex]");
    for (const [tab, n] of [["foes", 11], ["reactions", 7], ["relics", 25], ["wardens", 10]]) {
      await page.click(`[data-tab] [data-v="${tab}"]`);
      assert.equal(await page.locator(".entry").count(), n);
    }
    await page.click("[data-close]");
    await page.click('[data-isle="tide"]');
    await page.keyboard.press("Escape");
    await page.click('[data-s="shake"]');
    await page.click('[data-q] [data-v="low"]');
    await page.click("[data-close]");
    assert.deepEqual(await page.evaluate(() => { const s = JSON.parse(localStorage.getItem("skyroot-settings-v1")); return [s.shake, s.quality]; }), [false, "low"]);
    await page.evaluate(() => { const w = window.skyroot.game.world; w.startNight(); w.heart = 1; w.spawn("scuttler", w.island.heart); });
    await page.waitForSelector("[data-again]", { timeout: 8000 });
    assert.equal(await page.locator("[data-next]").count(), 0);
    await page.click("[data-home]");
    assert.equal(await page.locator(".isle").count(), 6);
    await browser.close();
    assert.deepEqual(errors, []);
  },
  // Every warden, evolution, foe, zone and spell rendered together on each isle.
  async render() {
    const { browser, page, errors } = await openGame({ progress: { stars: all, tutorial: true } });
    for (const isle of ["moss", "tide", "frost", "ember", "star", "endless"]) {
      const info = await page.evaluate(async (isle) => {
        const K = window.skyroot;
        K.stop();
        K.start(isle);
        const w = K.game.world;
        w.dew = 1e6;
        w.heart = w.heartMax = 999;
        const near = [...w.tiles].sort((a, b) => w.walk.dist[a.i] - w.walk.dist[b.i]).slice(8);
        let n = 0;
        for (const branch of [0, 1]) for (const k of w.kinds) for (const t of near) if (w.place(k, t).ok) { const u = w.wardenAt(t); w.upgrade(u); w.upgrade(u, branch); n++; break; }
        w.plan = Object.keys({ scuttler: 1, springer: 1, kettle: 1, moth: 1, saw: 1, mender: 1, brood: 1, magnet: 1, dredger: 1, bell: 1, sun: 1 }).map((type, i) => ({ t: i * 0.35, type, gate: i % w.island.gates.length, boss: i > 7, elite: i === 2 }));
        w.startNight();
        for (let i = 0; i < 420; i++) {
          if (i === 90) { w.cast("rain", 0, 0); w.cast("star", 2, 0); w.cast("lull"); }
          K.game.speed = 3;
          K.advanceFrame(1 / 30);
          if (i % 60 === 0) await new Promise((r) => setTimeout(r));
        }
        const gl = K.stage.renderer.getContext();
        const px = new Uint8Array(4);
        const lum = [];
        K.advanceFrame(0.001);
        for (let i = 1; i < 9; i++) { gl.readPixels((gl.drawingBufferWidth * i) / 9, gl.drawingBufferHeight / 2, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); lum.push(px[0] + px[1] + px[2]); }
        return { n, night: w.nightTime, lum, err: gl.getError(), views: K.stage.wardenViews.size === w.wardens.length && K.stage.foeViews.size === w.foes.length };
      }, isle);
      assert.equal(info.n, 20, isle);
      assert.ok(info.night > 15, `${isle} night advanced`);
      assert.equal(info.err, 0);
      assert.ok(info.views, "every simulated unit has exactly one view");
      assert.ok(Math.max(...info.lum) > 40 && Math.min(...info.lum) < 740, `${isle} picture is neither black nor blown out: ${info.lum}`);
      await page.evaluate(() => document.querySelector(".banner")?.remove());
      await page.screenshot({ path: `test-results/isle-${isle}.png` });
    }
    await browser.close();
    assert.deepEqual(errors, []);
  },
  async mobile() {
    const { browser, page, errors } = await openGame({ width: 390, height: 844, touch: true });
    await page.tap('[data-isle="moss"]');
    await page.waitForTimeout(1500);
    const at = await spot(page, "thorn", 1, 2);
    await page.tap('[data-kind="thorn"]');
    await page.touchscreen.tap(at.x, at.y);
    assert.equal(await page.evaluate(() => window.skyroot.game.world.wardens.length), 1);
    const fits = await page.evaluate(() => [...document.querySelectorAll(".go,.tool,.spell,.vital,[data-menu]")].every((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); }));
    assert.ok(fits, "controls are on screen and not covered");
    await page.waitForTimeout(700);
    await page.screenshot({ path: "test-results/mobile.png" });
    await browser.close();
    assert.deepEqual(errors, []);
  },
};
const pick = process.argv.slice(2);
const results = await Promise.allSettled((pick.length ? pick : Object.keys(suites)).map(async (name) => {
  const t = Date.now();
  await suites[name]();
  console.log(`ok   ${name} (${((Date.now() - t) / 1000).toFixed(1)}s)`);
}));
const failed = results.filter((r) => r.status === "rejected");
for (const f of failed) console.error("FAIL", f.reason?.stack || f.reason);
process.exit(failed.length ? 1 : 0);
