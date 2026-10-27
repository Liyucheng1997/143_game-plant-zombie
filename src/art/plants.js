import {
  INK, LW, ball, blush, brow, ell, eye, gloss, ink, leaf, linear, poly,
  radial, rgba, rng, rrect, shade, shaded, smile, tube,
} from "./paint.js";

// Rig specs for every plant. Each node is a pivot; parts are painted around
// it. Node order is draw order (back to front).

const LEAF = "#5aa72c";

function baseLeaves(color = LEAF) {
  return {
    box: [-0.5, -0.06, 0.5, 0.36],
    draw(ctx) {
      ell(ctx, 0, 0.02, 0.34, 0.07);
      ctx.fillStyle = "rgba(30,40,10,0.25)";
      ctx.fill();
      leaf(ctx, -0.03, 0.06, Math.PI * 0.75, 0.3, 0.1, shade(color, -0.12));
      leaf(ctx, 0.03, 0.06, Math.PI * 0.25, 0.3, 0.1, shade(color, -0.12));
      leaf(ctx, -0.02, 0.05, Math.PI * 0.95, 0.42, 0.11, color);
      leaf(ctx, 0.02, 0.05, Math.PI * 0.05, 0.42, 0.11, color);
      leaf(ctx, 0, 0.04, Math.PI * 0.5, 0.16, 0.08, shade(color, 0.1), { vein: false });
    },
  };
}

function stemPart(height, color = "#4f9a25", sideLeaf = false) {
  return {
    box: [-0.26, -0.03, 0.3, height + 0.04],
    draw(ctx) {
      if (sideLeaf) leaf(ctx, 0.02, height * 0.42, Math.PI * 0.14, 0.24, 0.08, LEAF);
      tube(ctx, [[0, 0], [0.04, height * 0.35], [-0.03, height * 0.7], [0, height]], 0.07, color);
    },
  };
}

// ---- pea family -----------------------------------------------------------

function shooterHead(p) {
  return {
    box: [-0.42, -0.16, 0.52, 0.6],
    draw(ctx) {
      // Back tuft: leaves, or ice crystals for the snow pea.
      if (p.ice) {
        for (const [x, y, a, l] of [[-0.2, 0.34, 2.3, 0.22], [-0.24, 0.24, 2.75, 0.2], [-0.12, 0.4, 1.9, 0.18]]) {
          const tip = [x + Math.cos(a) * l, y + Math.sin(a) * l];
          const n = [-Math.sin(a) * 0.05, Math.cos(a) * 0.05];
          poly(ctx, [[x + n[0], y + n[1]], tip, [x - n[0], y - n[1]]]);
          ink(ctx, linear(ctx, x, y, tip[0], tip[1], [[0, "#8fdcf5"], [1, "#f2fdff"]]));
        }
      } else {
        leaf(ctx, -0.17, 0.33, Math.PI * 0.8, 0.22, 0.075, p.leaf);
        if (p.doubleTuft) leaf(ctx, -0.22, 0.24, Math.PI * 0.92, 0.2, 0.07, shade(p.leaf, -0.1));
        leaf(ctx, -0.12, 0.38, Math.PI * 0.62, 0.17, 0.06, shade(p.leaf, 0.08));
      }
      // Snout.
      poly(ctx, [[0.06, 0.315], [0.34, 0.33], [0.34, 0.13], [0.06, 0.12]]);
      ink(ctx, linear(ctx, 0, 0.33, 0, 0.12, [[0, shade(p.base, 0.3)], [0.5, p.base], [1, shade(p.base, -0.35)]]));
      ball(ctx, -0.04, 0.21, 0.27, 0.255, p.base, { amount: 0.42 });
      const r = rng(p.seed);
      for (let i = 0; i < 5; i++) {
        ell(ctx, -0.18 + r() * 0.22, 0.08 + r() * 0.16, 0.02 + r() * 0.02, 0.016 + r() * 0.015);
        ctx.fillStyle = rgba(shade(p.base, -0.4), 0.28);
        ctx.fill();
      }
      ell(ctx, 0.375, 0.23, 0.075, 0.12);
      ink(ctx, shaded(ctx, 0.375, 0.23, 0.075, 0.12, shade(p.base, 0.12)));
      ell(ctx, 0.39, 0.23, 0.04, 0.078);
      ink(ctx, radial(ctx, 0.39, 0.23, 0.08, [[0, "#0d1806"], [1, shade(p.base, -0.6)]]), LW * 0.6);
      if (p.ice) {
        // Frosted rim.
        ell(ctx, 0.36, 0.3, 0.05, 0.03);
        ctx.fillStyle = "rgba(255,255,255,0.85)";
        ctx.fill();
      }
      blush(ctx, 0.08, 0.12, 0.05, p.ice ? "#c0e8ff" : "#ffb36b", 0.4);
    },
  };
}
function shooterEye(p) {
  return {
    box: [-0.13, -0.12, 0.14, 0.16],
    draw(ctx) {
      eye(ctx, 0, 0, 0.068, 0.085, { lookX: 0.35, lookY: 0.05, pupil: 0.55 });
      if (p.angry) brow(ctx, -0.08, 0.1, 0.1, 0.055, 0.032);
      else brow(ctx, -0.05, 0.11, 0.07, 0.115, 0.018);
    },
  };
}
function shooterRig(p) {
  return {
    nodes: [
      { name: "leaves", at: [0, 0], part: baseLeaves(p.leaf) },
      { name: "stem", at: [0, 0.05], part: stemPart(0.4, shade(p.leaf, -0.08)) },
      { name: "head", parent: "stem", at: [0, 0.38], part: shooterHead(p) },
      { name: "eye", parent: "head", at: [0.06, 0.27], part: shooterEye(p) },
    ],
  };
}

// ---- sunflower ------------------------------------------------------------

function petalRing(count, inner, len, wid, color, offset = 0) {
  return (ctx) => {
    for (let i = 0; i < count; i++) {
      const a = offset + (i / count) * Math.PI * 2;
      leaf(ctx, Math.cos(a) * inner, Math.sin(a) * inner, a, len, wid, color, { vein: false });
    }
  };
}
const sunflower = () => ({
  nodes: [
    { name: "leaves", at: [0, 0], part: baseLeaves() },
    { name: "stem", at: [0, 0.05], part: stemPart(0.5, "#4f9a25", true) },
    { name: "head", parent: "stem", at: [0, 0.5] },
    { name: "glow", parent: "head", at: [0, 0.04], glow: { color: 0xffd34a, size: 1.2, opacity: 0 } },
    {
      name: "petals",
      parent: "head",
      at: [0, 0.04],
      part: {
        box: [-0.42, -0.42, 0.42, 0.42],
        draw(ctx) {
          petalRing(13, 0.1, 0.28, 0.085, "#f39a1c", Math.PI / 13)(ctx);
          petalRing(13, 0.1, 0.25, 0.09, "#ffd02a")(ctx);
        },
      },
    },
    {
      name: "face",
      parent: "head",
      at: [0, 0.04],
      part: {
        box: [-0.24, -0.24, 0.24, 0.24],
        draw(ctx) {
          ball(ctx, 0, 0, 0.19, 0.185, "#b0662c", { specAlpha: 0.25 });
          ctx.save();
          ell(ctx, 0, 0, 0.19, 0.185);
          ctx.clip();
          for (let ring = 0; ring < 3; ring++)
            for (let i = 0; i < 8 + ring * 6; i++) {
              const a = (i / (8 + ring * 6)) * Math.PI * 2 + ring;
              const d = 0.05 + ring * 0.05;
              ell(ctx, Math.cos(a) * d, Math.sin(a) * d, 0.011, 0.011);
              ctx.fillStyle = "rgba(70,30,8,0.35)";
              ctx.fill();
            }
          ctx.restore();
          smile(ctx, 0, -0.045, 0.12, 0.06, LW * 1.1);
          blush(ctx, -0.11, -0.03, 0.045, "#ff6f4a", 0.45);
          blush(ctx, 0.11, -0.03, 0.045, "#ff6f4a", 0.45);
        },
      },
    },
    {
      name: "eyes",
      parent: "head",
      at: [0, 0.085],
      part: {
        box: [-0.12, -0.07, 0.12, 0.07],
        draw(ctx) {
          for (const x of [-0.06, 0.06]) {
            ell(ctx, x, 0, 0.03, 0.045);
            ctx.fillStyle = INK;
            ctx.fill();
            ell(ctx, x - 0.01, 0.018, 0.011, 0.013);
            ctx.fillStyle = "#fff";
            ctx.fill();
          }
        },
      },
    },
  ],
});

// ---- wall-nut ---------------------------------------------------------------

const wallnut = () => ({
  nodes: [
    {
      name: "body",
      at: [0, 0],
      part: {
        box: [-0.4, -0.05, 0.4, 0.92],
        variants: 3,
        draw(ctx, damage) {
          ell(ctx, 0, 0.03, 0.32, 0.06);
          ctx.fillStyle = "rgba(30,25,10,0.28)";
          ctx.fill();
          ball(ctx, 0, 0.44, 0.335, 0.43, "#c78542", { amount: 0.34, specAlpha: 0.4 });
          ctx.save();
          ell(ctx, 0, 0.44, 0.335, 0.43);
          ctx.clip();
          // Shell grain.
          ctx.strokeStyle = "rgba(90,45,12,0.35)";
          ctx.lineWidth = LW * 0.7;
          for (const [x, s] of [[-0.2, 1], [-0.05, 0.6], [0.14, -0.8], [0.25, -1]]) {
            ctx.beginPath();
            ctx.moveTo(x, 0.86);
            ctx.quadraticCurveTo(x + s * 0.06, 0.55, x - s * 0.02, 0.2);
            ctx.stroke();
          }
          ell(ctx, 0, 0.88, 0.2, 0.08);
          ctx.fillStyle = "rgba(110,60,20,0.4)";
          ctx.fill();
          if (damage >= 1) {
            ctx.strokeStyle = INK;
            ctx.lineWidth = LW * 0.8;
            poly(ctx, [[0.06, 0.87], [0.02, 0.76], [0.08, 0.7], [0.03, 0.6]], false);
            ctx.stroke();
            poly(ctx, [[-0.3, 0.5], [-0.22, 0.47], [-0.24, 0.38]], false);
            ctx.stroke();
          }
          if (damage >= 2) {
            poly(ctx, [[0.18, 0.86], [0.36, 0.78], [0.36, 0.95]]);
            ctx.fillStyle = "#3a2410";
            ctx.fill();
            poly(ctx, [[0.2, 0.84], [0.15, 0.68], [0.22, 0.58], [0.16, 0.45], [0.22, 0.32]], false);
            ctx.stroke();
            poly(ctx, [[-0.1, 0.06], [-0.06, 0.16], [-0.12, 0.24]], false);
            ctx.stroke();
          }
          ctx.restore();
          // Mouth gets more worried as the shell breaks.
          if (damage === 0) smile(ctx, 0.05, 0.27, 0.12, 0.015);
          else if (damage === 1) {
            ctx.beginPath();
            ctx.moveTo(-0.02, 0.27);
            ctx.bezierCurveTo(0.02, 0.3, 0.06, 0.24, 0.12, 0.28);
            ctx.lineWidth = LW;
            ctx.strokeStyle = INK;
            ctx.stroke();
          } else {
            ell(ctx, 0.05, 0.26, 0.06, 0.035);
            ink(ctx, "#3b1c0c");
          }
        },
      },
    },
    {
      name: "eyes",
      parent: "body",
      at: [0.03, 0.56],
      part: {
        box: [-0.18, -0.11, 0.2, 0.13],
        draw(ctx) {
          eye(ctx, -0.085, 0, 0.068, 0.085, { pupil: 0 });
          eye(ctx, 0.095, 0, 0.068, 0.085, { pupil: 0 });
        },
      },
    },
    {
      name: "pupils",
      parent: "eyes",
      at: [0, 0],
      part: {
        box: [-0.16, -0.06, 0.18, 0.06],
        draw(ctx) {
          for (const x of [-0.07, 0.115]) {
            ell(ctx, x, -0.005, 0.03, 0.036);
            ctx.fillStyle = INK;
            ctx.fill();
            ell(ctx, x - 0.01, 0.01, 0.01, 0.01);
            ctx.fillStyle = "#fff";
            ctx.fill();
          }
        },
      },
    },
    {
      name: "brows",
      parent: "body",
      at: [0.03, 0.68],
      part: {
        box: [-0.18, -0.04, 0.2, 0.05],
        draw(ctx) {
          brow(ctx, -0.14, 0.0, -0.04, 0.01, 0.022);
          brow(ctx, 0.05, 0.01, 0.15, 0.0, 0.022);
        },
      },
    },
  ],
});

// ---- cherry bomb ----------------------------------------------------------

function cherry(face) {
  return {
    box: [-0.24, -0.24, 0.24, 0.24],
    draw(ctx) {
      ball(ctx, 0, 0, 0.2, 0.195, "#e0283a", { amount: 0.42 });
      brow(ctx, -0.12, 0.09, -0.02, 0.05, 0.034);
      brow(ctx, 0.03, 0.05, 0.13, 0.09, 0.034);
      eye(ctx, -0.065, 0.015, 0.042, 0.04, { lookX: 0.2, lookY: -0.2, pupil: 0.6 });
      eye(ctx, 0.075, 0.015, 0.042, 0.04, { lookX: 0.2, lookY: -0.2, pupil: 0.6 });
      if (face === 0) {
        rrect(ctx, -0.07, -0.12, 0.15, 0.06, 0.02);
        ink(ctx, "#fff8ee", LW * 0.9);
        ctx.beginPath();
        for (const x of [-0.035, 0, 0.035, 0.07]) {
          ctx.moveTo(x, -0.12);
          ctx.lineTo(x, -0.06);
        }
        ctx.moveTo(-0.07, -0.09);
        ctx.lineTo(0.08, -0.09);
        ctx.lineWidth = LW * 0.5;
        ctx.strokeStyle = INK;
        ctx.stroke();
      } else {
        ell(ctx, 0.01, -0.09, 0.055, 0.045);
        ink(ctx, "#5a0d12");
        ell(ctx, 0.01, -0.115, 0.03, 0.015);
        ctx.fillStyle = "#ff7a7a";
        ctx.fill();
      }
    },
  };
}
const bomb = () => ({
  nodes: [
    {
      name: "stems",
      at: [0, 0],
      part: {
        box: [-0.3, 0.2, 0.32, 0.84],
        draw(ctx) {
          tube(ctx, [[-0.16, 0.4], [-0.12, 0.6], [0.02, 0.73]], 0.035, "#5d8f2a", { shadow: false });
          tube(ctx, [[0.16, 0.36], [0.13, 0.58], [0.02, 0.73]], 0.035, "#5d8f2a", { shadow: false });
          leaf(ctx, 0.02, 0.73, Math.PI * 0.12, 0.22, 0.075, LEAF);
        },
      },
    },
    { name: "glow", at: [0, 0.25], glow: { color: 0xff5a3a, size: 1.4, opacity: 0 } },
    { name: "cherryL", at: [-0.16, 0.25], part: cherry(0) },
    { name: "cherryR", at: [0.16, 0.21], part: cherry(1) },
  ],
});

// ---- spike weed -------------------------------------------------------------

const spike = () => ({
  nodes: [
    {
      name: "spikes",
      at: [0, 0.03],
      part: {
        box: [-0.5, -0.02, 0.5, 0.26],
        draw(ctx) {
          for (let i = 0; i < 6; i++) {
            const x = -0.38 + i * 0.152;
            const h = i % 2 ? 0.17 : 0.2;
            poly(ctx, [[x - 0.055, 0], [x, h], [x + 0.055, 0]]);
            ink(ctx, linear(ctx, x - 0.05, 0, x + 0.05, 0, [[0, "#f2f8fa"], [0.45, "#aebcc4"], [1, "#56646d"]]));
            ctx.beginPath();
            ctx.moveTo(x - 0.015, 0.03);
            ctx.lineTo(x - 0.004, h - 0.03);
            ctx.lineWidth = LW * 0.6;
            ctx.strokeStyle = "rgba(255,255,255,0.8)";
            ctx.stroke();
          }
        },
      },
    },
    {
      name: "mat",
      at: [0, 0],
      part: {
        box: [-0.52, -0.12, 0.52, 0.14],
        draw(ctx) {
          ell(ctx, 0, -0.04, 0.5, 0.07);
          ctx.fillStyle = "rgba(20,30,10,0.3)";
          ctx.fill();
          rrect(ctx, -0.47, -0.06, 0.94, 0.13, 0.06);
          ink(ctx, linear(ctx, 0, 0.07, 0, -0.06, [[0, "#6f9c3a"], [0.5, "#4c7a26"], [1, "#2f5216"]]));
          ctx.save();
          rrect(ctx, -0.47, -0.06, 0.94, 0.13, 0.06);
          ctx.clip();
          ctx.strokeStyle = "rgba(25,45,10,0.55)";
          ctx.lineWidth = LW * 0.7;
          for (let x = -0.5; x < 0.55; x += 0.07) {
            ctx.beginPath();
            ctx.moveTo(x, -0.07);
            ctx.lineTo(x + 0.06, 0.08);
            ctx.stroke();
          }
          ctx.restore();
          for (let i = 0; i < 5; i++) {
            const x = -0.34 + i * 0.17;
            ell(ctx, x, 0.0, 0.02, 0.02);
            ink(ctx, "#c9d3d8", LW * 0.5);
          }
        },
      },
    },
  ],
});

// ---- melon pult -------------------------------------------------------------

export function melonPart(r = 0.13) {
  return {
    box: [-r - 0.03, -r - 0.03, r + 0.03, r + 0.03],
    draw(ctx) {
      ell(ctx, 0, 0, r, r * 0.92);
      ink(ctx, shaded(ctx, 0, 0, r, r, "#4fae3e", 0.35));
      ctx.save();
      ell(ctx, 0, 0, r, r * 0.92);
      ctx.clip();
      ctx.strokeStyle = "#1d5c1a";
      ctx.lineWidth = r * 0.2;
      for (const x of [-0.6, -0.2, 0.2, 0.6]) {
        ctx.beginPath();
        ctx.moveTo(x * r - 0.03, r);
        ctx.bezierCurveTo(x * r + 0.05, r * 0.3, x * r - 0.05, -r * 0.3, x * r + 0.02, -r);
        ctx.stroke();
      }
      ctx.restore();
      ell(ctx, 0, 0, r, r * 0.92);
      ink(ctx, null);
      gloss(ctx, -r * 0.4, r * 0.4, r * 0.35, r * 0.2, 0.6);
    },
  };
}
const cannon = () => ({
  nodes: [
    {
      name: "body",
      at: [0, 0],
      part: {
        box: [-0.5, -0.05, 0.46, 0.56],
        draw(ctx) {
          ell(ctx, 0, 0.02, 0.36, 0.07);
          ctx.fillStyle = "rgba(20,30,10,0.28)";
          ctx.fill();
          leaf(ctx, -0.06, 0.07, Math.PI * 0.93, 0.4, 0.1, LEAF);
          leaf(ctx, 0.06, 0.07, Math.PI * 0.07, 0.38, 0.1, LEAF);
          ball(ctx, 0, 0.25, 0.31, 0.235, "#7cc650", { amount: 0.36, specAlpha: 0.4 });
          ctx.save();
          ell(ctx, 0, 0.25, 0.31, 0.235);
          ctx.clip();
          ctx.strokeStyle = "rgba(40,90,20,0.5)";
          ctx.lineWidth = LW * 0.8;
          for (const s of [-1, 1]) {
            ctx.beginPath();
            ctx.moveTo(0, 0.02);
            ctx.quadraticCurveTo(s * 0.32, 0.18, s * 0.18, 0.48);
            ctx.stroke();
          }
          ctx.restore();
          eye(ctx, 0.13, 0.3, 0.055, 0.068, { lookX: 0.4, pupil: 0.55 });
          brow(ctx, 0.06, 0.39, 0.2, 0.36, 0.03);
          ctx.beginPath();
          ctx.moveTo(0.12, 0.16);
          ctx.quadraticCurveTo(0.2, 0.15, 0.25, 0.19);
          ctx.lineWidth = LW;
          ctx.strokeStyle = INK;
          ctx.stroke();
        },
      },
    },
    {
      name: "arm",
      at: [-0.1, 0.42],
      part: {
        box: [-0.62, -0.1, 0.06, 0.14],
        draw(ctx) {
          tube(ctx, [[0, 0], [-0.2, 0.06], [-0.4, 0.02]], 0.045, "#4f9a25");
          ctx.beginPath();
          ctx.moveTo(-0.58, 0.04);
          ctx.quadraticCurveTo(-0.46, -0.12, -0.33, 0.04);
          ctx.closePath();
          ink(ctx, linear(ctx, 0, 0.04, 0, -0.07, [[0, "#c58a46"], [1, "#6d4419"]]));
          ctx.strokeStyle = "rgba(60,30,8,0.6)";
          ctx.lineWidth = LW * 0.6;
          for (const x of [-0.52, -0.46, -0.4]) {
            ctx.beginPath();
            ctx.moveTo(x, 0.03);
            ctx.lineTo(x + 0.02, -0.05);
            ctx.stroke();
          }
        },
      },
    },
    { name: "melon", parent: "arm", at: [-0.455, 0.12], part: melonPart(0.12) },
  ],
});

// ---- lightning bloom --------------------------------------------------------

const lightning = () => ({
  nodes: [
    { name: "leaves", at: [0, 0], part: baseLeaves("#4f9a52") },
    { name: "stem", at: [0, 0.05], part: stemPart(0.48, "#467f3c", true) },
    { name: "head", parent: "stem", at: [0, 0.48] },
    { name: "glow", parent: "head", at: [0, 0.04], glow: { color: 0xa070ff, size: 1.1, opacity: 0.45 } },
    {
      name: "petals",
      parent: "head",
      at: [0, 0.04],
      part: {
        box: [-0.4, -0.4, 0.4, 0.4],
        draw(ctx) {
          for (let i = 0; i < 6; i++) {
            const a = Math.PI / 2 + (i / 6) * Math.PI * 2 + Math.PI / 6;
            leaf(ctx, Math.cos(a) * 0.08, Math.sin(a) * 0.08, a, 0.22, 0.08, "#6b3fd0", { vein: false });
          }
          for (let i = 0; i < 6; i++) {
            const a = Math.PI / 2 + (i / 6) * Math.PI * 2;
            const P = (u, v) => [Math.cos(a) * u - Math.sin(a) * v, Math.sin(a) * u + Math.cos(a) * v];
            // Zig-zag lightning petals.
            poly(ctx, [P(0.08, 0.06), P(0.2, 0.07), P(0.24, 0.0), P(0.36, 0.02), P(0.25, -0.06), P(0.2, -0.02), P(0.08, -0.06)]);
            ink(ctx, linear(ctx, ...P(0.08, 0), ...P(0.36, 0), [[0, "#8b5cf6"], [1, "#e4d4ff"]]));
          }
        },
      },
    },
    {
      name: "orb",
      parent: "head",
      at: [0, 0.04],
      part: {
        box: [-0.18, -0.18, 0.18, 0.18],
        draw(ctx) {
          ell(ctx, 0, 0, 0.14, 0.14);
          ink(ctx, radial(ctx, -0.03, 0.04, 0.2, [[0, "#ffffff"], [0.35, "#efe4ff"], [0.75, "#b493ff"], [1, "#6a3fd6"]]));
          for (const x of [-0.05, 0.05]) {
            ell(ctx, x, 0.035, 0.022, 0.032);
            ctx.fillStyle = "#2a1460";
            ctx.fill();
          }
          smile(ctx, 0, -0.04, 0.07, 0.035, LW * 0.8);
          gloss(ctx, -0.05, 0.07, 0.05, 0.03, 0.8);
        },
      },
    },
  ],
});

const pea = { base: "#7ccc3c", leaf: "#5aa72c", seed: 3 };
export const plantRigs = {
  sunflower,
  shooter: () => shooterRig(pea),
  wallnut,
  ice: () => shooterRig({ base: "#78cdf0", leaf: "#4fa0b8", seed: 9, ice: true }),
  bomb,
  repeater: () => shooterRig({ base: "#4ea42c", leaf: "#3f8f24", seed: 5, doubleTuft: true, angry: true }),
  spike,
  cannon,
  lightning,
};

