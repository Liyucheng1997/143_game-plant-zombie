import { chromium } from "playwright";

export const URL_ = process.env.GAME_URL || "http://localhost:5173";
const channel = process.env.BROWSER_CHANNEL ?? "chrome";
// The game never asks for pointer lock, but a 3D page must not be able to grab
// the real cursor during a test run, so the API is stubbed on every page.
const noPointerLock = () => {
  let el = null;
  const fire = () => setTimeout(() => document.dispatchEvent(new Event("pointerlockchange")));
  Object.defineProperty(Document.prototype, "pointerLockElement", { configurable: true, get: () => el });
  Element.prototype.requestPointerLock = function () { el = this; fire(); return Promise.resolve(); };
  Document.prototype.exitPointerLock = function () { if (el) { el = null; fire(); } };
};
export async function openGame({ width = 1440, height = 900, touch = false, progress = null, context: extra = {} } = {}) {
  const browser = await chromium.launch({ headless: true, ...(channel ? { channel } : {}), args: ["--autoplay-policy=no-user-gesture-required", "--enable-gpu", "--ignore-gpu-blocklist"] });
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, ...extra });
  const page = await context.newPage();
  await page.addInitScript(noPointerLock);
  if (progress) await page.addInitScript((p) => localStorage.getItem("skyroot-nocturne-v1") ?? localStorage.setItem("skyroot-nocturne-v1", JSON.stringify(p)), progress);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.stack || e.message));
  page.on("console", (m) => { if (["error", "warning"].includes(m.type()) && !/GPU stall|GL Driver/.test(m.text())) errors.push(m.text().slice(0, 600)); });
  await page.goto(URL_);
  await page.waitForFunction(() => window.ready === true, null, { timeout: 60000 });
  return { browser, page, errors };
}
