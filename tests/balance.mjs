// Parallel balance sweep with the greedy bot: node tests/balance.mjs [campaign|endless]
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import os from "node:os";
import { playBot } from "./bot.mjs";
import { ISLES, ENDLESS } from "../src/sim/data.js";

if (isMainThread) {
  const what = process.argv[2] || "all";
  const jobs = [];
  if (what !== "endless")
    ISLES.forEach((d, i) => ["gentle", "normal", "harsh"].forEach((difficulty) => [true, false].forEach((elements) => jobs.push({ isle: i, difficulty, elements }))));
  if (what !== "campaign") for (let seed = 1; seed <= 6; seed++) jobs.push({ isle: -1, seed, difficulty: "normal", elements: true });
  const lines = [];
  let next = 0;
  const size = Math.min(jobs.length, Math.max(2, Math.floor(os.cpus().length / 2)));
  await Promise.all(
    Array.from({ length: size }, () => new Promise((resolve, reject) => {
      const worker = new Worker(new URL(import.meta.url), { workerData: true });
      const feed = () => (next < jobs.length ? worker.postMessage({ ...jobs[next], at: next++ }) : (worker.terminate(), resolve()));
      worker.on("message", ({ at, line }) => { lines[at] = line; feed(); });
      worker.on("error", reject);
      feed();
    })),
  );
  console.log(lines.join("\n"));
} else if (workerData) {
  parentPort.on("message", ({ isle, seed, difficulty, elements, at }) => {
    const def = isle < 0 ? ENDLESS : ISLES[isle];
    const w = playBot(def, { seed, difficulty, elements, unlocked: isle < 0 ? 99 : isle + 1, maxNights: 24 });
    parentPort.postMessage({ at, line: `${def.id.padEnd(8)}${difficulty.padEnd(7)}${elements ? "mixed " : "thorns"} ${w.phase.padEnd(5)} night ${String(w.night).padStart(2)} heart ${w.heart}/${w.heartMax} wardens ${w.wardens.length} kills ${w.stats.kills} ${JSON.stringify(w.stats.reactions)}` });
  });
}
