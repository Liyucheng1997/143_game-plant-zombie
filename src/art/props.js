import {
  LW, ball, ell, gloss, ink, line, linear, poly, radial, rrect, shaded, smile, tube,
} from "./paint.js";
import { melonPart } from "./plants.js";

export const sunRig = () => ({
  nodes: [
    { name: "glow", at: [0, 0], glow: { color: 0xffc83a, size: 1.25, opacity: 0.75 } },
    {
      name: "rays",
      at: [0, 0],
      part: {
        box: [-0.34, -0.34, 0.34, 0.34],
        draw(ctx) {
          for (let i = 0; i < 12; i++) {
            const a = (i / 12) * Math.PI * 2;
            const len = i % 2 ? 0.26 : 0.31;
            const c = Math.cos(a);
            const s = Math.sin(a);
            poly(ctx, [[c * 0.12 - s * 0.05, s * 0.12 + c * 0.05], [c * len, s * len], [c * 0.12 + s * 0.05, s * 0.12 - c * 0.05]]);
            ink(ctx, linear(ctx, 0, 0, c * len, s * len, [[0, "#ffe25a"], [1, "#ff9d1c"]]), LW * 0.7, "#c2650c");
          }
        },
      },
    },
    {
      name: "core",
      at: [0, 0],
      part: {
        box: [-0.19, -0.19, 0.19, 0.19],
        draw(ctx) {
          ell(ctx, 0, 0, 0.16, 0.16);
          ink(ctx, radial(ctx, -0.05, 0.05, 0.24, [[0, "#fffbd0"], [0.4, "#ffe04a"], [1, "#ff9f14"]]), LW * 0.8, "#c2650c");
          ctx.lineWidth = LW * 0.8;
          ctx.strokeStyle = "#a54d08";
          for (const x of [-0.055, 0.055]) {
            ctx.beginPath();
            ctx.arc(x, 0.03, 0.025, Math.PI * 0.1, Math.PI * 0.9);
            ctx.stroke();
          }
          smile(ctx, 0, -0.035, 0.07, 0.035, LW * 0.8);
          gloss(ctx, -0.06, 0.07, 0.05, 0.03, 0.85);
        },
      },
    },
  ],
});

export const mowerRig = () => ({
  nodes: [
    {
      name: "body",
      at: [0, 0],
      part: {
        box: [-0.38, -0.04, 0.38, 0.56],
        draw(ctx) {
          ell(ctx, 0.04, 0.0, 0.34, 0.05);
          ctx.fillStyle = "rgba(20,25,10,0.3)";
          ctx.fill();
          // Handle and grass bag.
          tube(ctx, [[-0.1, 0.18], [-0.3, 0.5]], 0.03, "#8c949a");
          tube(ctx, [[-0.33, 0.48], [-0.25, 0.53]], 0.05, "#2b2b2b", { shadow: false });
          ell(ctx, -0.18, 0.17, 0.13, 0.1, 0.3);
          ink(ctx, shaded(ctx, -0.18, 0.17, 0.13, 0.1, "#8d9a52"));
          // Body shell.
          ctx.beginPath();
          ctx.moveTo(-0.14, 0.06);
          ctx.lineTo(0.34, 0.06);
          ctx.quadraticCurveTo(0.36, 0.2, 0.24, 0.25);
          ctx.lineTo(-0.06, 0.26);
          ctx.quadraticCurveTo(-0.16, 0.24, -0.14, 0.06);
          ctx.closePath();
          ink(ctx, linear(ctx, 0, 0.26, 0, 0.06, [[0, "#ff6a4a"], [0.5, "#e0301e"], [1, "#8c1a10"]]));
          gloss(ctx, 0.05, 0.22, 0.14, 0.025, 0.55, 0);
          // Engine block.
          rrect(ctx, -0.02, 0.24, 0.17, 0.1, 0.02);
          ink(ctx, linear(ctx, 0, 0.34, 0, 0.24, [[0, "#d0d6da"], [1, "#6a747a"]]));
          for (const x of [0.02, 0.06, 0.1]) line(ctx, [[x, 0.26], [x, 0.32]], 0.008, "#4a5257");
          tube(ctx, [[0.16, 0.3], [0.22, 0.36]], 0.025, "#3d3d3d", { shadow: false });
          line(ctx, [[-0.12, 0.1], [0.32, 0.1]], 0.012, "#f7c843");
        },
      },
    },
    ...[[-0.06, "wheelA"], [0.25, "wheelB"]].map(([x, name]) => ({
      name,
      at: [x, 0.065],
      part: {
        box: [-0.09, -0.09, 0.09, 0.09],
        draw(ctx) {
          ell(ctx, 0, 0, 0.07, 0.07);
          ink(ctx, radial(ctx, -0.02, 0.02, 0.09, [[0, "#4a4a4a"], [1, "#151515"]]));
          ell(ctx, 0, 0, 0.032, 0.032);
          ink(ctx, "#c7ced2", LW * 0.6);
          line(ctx, [[-0.055, 0], [0.055, 0]], 0.012, "#707070");
          line(ctx, [[0, -0.055], [0, 0.055]], 0.012, "#707070");
        },
      },
    })),
  ],
});

function peaPart(base, opts = {}) {
  return {
    box: [-0.13, -0.13, 0.13, 0.13],
    draw(ctx) {
      ball(ctx, 0, 0, 0.095, 0.095, base, { amount: 0.45, specAlpha: 0.75 });
      if (opts.frost) {
        ctx.strokeStyle = "rgba(255,255,255,0.9)";
        ctx.lineWidth = 0.012;
        for (const [x, y] of [[0.03, -0.02], [-0.03, -0.04]]) {
          ctx.beginPath();
          ctx.moveTo(x - 0.025, y);
          ctx.lineTo(x + 0.025, y);
          ctx.moveTo(x, y - 0.025);
          ctx.lineTo(x, y + 0.025);
          ctx.stroke();
        }
      }
    },
  };
}
export const projectileRigs = {
  pea: () => ({ nodes: [{ name: "ball", at: [0, 0], part: peaPart("#86d23e") }] }),
  snow: () => ({
    nodes: [
      { name: "glow", at: [0, 0], glow: { color: 0x7fdcff, size: 0.5, opacity: 0.8 } },
      { name: "ball", at: [0, 0], part: peaPart("#9fe6ff", { frost: true }) },
    ],
  }),
  melon: () => ({ nodes: [{ name: "ball", at: [0, 0], part: melonPart(0.15) }] }),
};

// ---- flat textures for particles, shadows and glows -------------------------

function canvasTexture(size, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  draw(ctx, size);
  return canvas;
}
export const flatTextures = {
  soft: () =>
    canvasTexture(64, (ctx, s) => {
      ctx.fillStyle = radial(ctx, s / 2, s / 2, s / 2, [[0, "rgba(255,255,255,1)"], [0.35, "rgba(255,255,255,0.6)"], [1, "rgba(255,255,255,0)"]]);
      ctx.fillRect(0, 0, s, s);
    }),
  glow: () =>
    canvasTexture(128, (ctx, s) => {
      ctx.fillStyle = radial(ctx, s / 2, s / 2, s / 2, [[0, "rgba(255,255,255,0.9)"], [0.25, "rgba(255,255,255,0.45)"], [0.6, "rgba(255,255,255,0.12)"], [1, "rgba(255,255,255,0)"]]);
      ctx.fillRect(0, 0, s, s);
    }),
  shadow: () =>
    canvasTexture(64, (ctx, s) => {
      ctx.fillStyle = radial(ctx, s / 2, s / 2, s / 2, [[0, "rgba(10,20,5,0.55)"], [0.6, "rgba(10,20,5,0.35)"], [1, "rgba(10,20,5,0)"]]);
      ctx.fillRect(0, 0, s, s);
    }),
  dot: () =>
    canvasTexture(32, (ctx, s) => {
      ctx.beginPath();
      ctx.arc(s / 2, s / 2, s * 0.42, 0, Math.PI * 2);
      ctx.fillStyle = "#fff";
      ctx.fill();
      ctx.lineWidth = s * 0.08;
      ctx.strokeStyle = "rgba(0,0,0,0.35)";
      ctx.stroke();
    }),
  spark: () =>
    canvasTexture(64, (ctx, s) => {
      ctx.fillStyle = radial(ctx, s / 2, s / 2, s / 2, [[0, "rgba(255,255,255,1)"], [0.15, "rgba(255,255,255,0.8)"], [1, "rgba(255,255,255,0)"]]);
      ctx.beginPath();
      ctx.moveTo(s / 2, 0);
      ctx.lineTo(s * 0.58, s * 0.42);
      ctx.lineTo(s, s / 2);
      ctx.lineTo(s * 0.58, s * 0.58);
      ctx.lineTo(s / 2, s);
      ctx.lineTo(s * 0.42, s * 0.58);
      ctx.lineTo(0, s / 2);
      ctx.lineTo(s * 0.42, s * 0.42);
      ctx.closePath();
      ctx.fill();
    }),
  smoke: () =>
    canvasTexture(64, (ctx, s) => {
      for (const [x, y, r] of [[0.5, 0.55, 0.3], [0.35, 0.45, 0.22], [0.65, 0.42, 0.22], [0.5, 0.35, 0.2]]) {
        ctx.fillStyle = radial(ctx, x * s, y * s, r * s, [[0, "rgba(255,255,255,0.75)"], [1, "rgba(255,255,255,0)"]]);
        ctx.fillRect(0, 0, s, s);
      }
    }),
  leaf: () =>
    canvasTexture(48, (ctx, s) => {
      ctx.translate(s / 2, s / 2);
      ctx.beginPath();
      ctx.moveTo(-s * 0.4, 0);
      ctx.quadraticCurveTo(0, -s * 0.32, s * 0.4, 0);
      ctx.quadraticCurveTo(0, s * 0.32, -s * 0.4, 0);
      ctx.fillStyle = "#fff";
      ctx.fill();
      ctx.lineWidth = s * 0.05;
      ctx.strokeStyle = "rgba(0,0,0,0.4)";
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-s * 0.35, 0);
      ctx.lineTo(s * 0.3, 0);
      ctx.stroke();
    }),
  chunk: () =>
    canvasTexture(32, (ctx, s) => {
      ctx.beginPath();
      ctx.moveTo(s * 0.2, s * 0.3);
      ctx.lineTo(s * 0.6, s * 0.12);
      ctx.lineTo(s * 0.88, s * 0.45);
      ctx.lineTo(s * 0.7, s * 0.85);
      ctx.lineTo(s * 0.25, s * 0.75);
      ctx.closePath();
      ctx.fillStyle = "#fff";
      ctx.fill();
      ctx.lineWidth = s * 0.08;
      ctx.strokeStyle = "rgba(0,0,0,0.45)";
      ctx.stroke();
    }),
  shard: () =>
    canvasTexture(32, (ctx, s) => {
      ctx.beginPath();
      ctx.moveTo(s / 2, s * 0.05);
      ctx.lineTo(s * 0.68, s / 2);
      ctx.lineTo(s / 2, s * 0.95);
      ctx.lineTo(s * 0.32, s / 2);
      ctx.closePath();
      ctx.fillStyle = "#fff";
      ctx.fill();
      ctx.lineWidth = s * 0.05;
      ctx.strokeStyle = "rgba(40,120,160,0.6)";
      ctx.stroke();
    }),
  drop: () =>
    canvasTexture(64, (ctx, s) => {
      ctx.fillStyle = linear(ctx, s / 2, 0, s / 2, s, [[0, "rgba(255,255,255,0)"], [1, "rgba(255,255,255,0.85)"]]);
      ctx.fillRect(s * 0.47, 0, s * 0.06, s);
    }),
  ring: () =>
    canvasTexture(128, (ctx, s) => {
      ctx.beginPath();
      ctx.arc(s / 2, s / 2, s * 0.4, 0, Math.PI * 2);
      ctx.lineWidth = s * 0.08;
      ctx.strokeStyle = "#fff";
      ctx.shadowColor = "#fff";
      ctx.shadowBlur = s * 0.08;
      ctx.stroke();
    }),
  star: () =>
    canvasTexture(48, (ctx, s) => {
      ctx.translate(s / 2, s / 2);
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? s * 0.2 : s * 0.46;
        const a = -Math.PI / 2 + (i / 10) * Math.PI * 2;
        ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fillStyle = "#fff";
      ctx.fill();
    }),
  beam: () => {
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 256;
    const ctx = canvas.getContext("2d");
    const across = ctx.createLinearGradient(0, 0, 64, 0);
    across.addColorStop(0, "rgba(255,255,255,0)");
    across.addColorStop(0.5, "rgba(255,255,255,1)");
    across.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = across;
    ctx.fillRect(0, 0, 64, 256);
    ctx.globalCompositeOperation = "destination-in";
    const along = ctx.createLinearGradient(0, 0, 0, 256);
    along.addColorStop(0, "rgba(255,255,255,1)");
    along.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = along;
    ctx.fillRect(0, 0, 64, 256);
    return canvas;
  },
  heal: () =>
    canvasTexture(48, (ctx, s) => {
      ctx.fillStyle = "#fff";
      ctx.fillRect(s * 0.38, s * 0.12, s * 0.24, s * 0.76);
      ctx.fillRect(s * 0.12, s * 0.38, s * 0.76, s * 0.24);
    }),
};

