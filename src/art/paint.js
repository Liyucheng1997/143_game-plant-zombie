// Canvas painting toolkit for the cartoon style: bold ink outlines, soft
// gradient shading and glossy highlights. Parts are drawn in world units with
// the pivot at the origin and y pointing up, so rigs can be authored in the
// same coordinates the game uses.

export const PX = 240; // texture pixels per world unit
export const LW = 0.022; // default ink width in world units
export const INK = "#1d2610";

export function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const toHex = (rgb) =>
  "#" + rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
export function mix(a, b, t) {
  const x = hexToRgb(a);
  const y = hexToRgb(b);
  return toHex(x.map((v, i) => v + (y[i] - v) * t));
}
// amount > 0 lightens towards white, < 0 darkens towards a deep tone.
export const shade = (hex, amount) =>
  amount >= 0 ? mix(hex, "#ffffff", amount) : mix(hex, "#10140a", -amount);
export const rgba = (hex, alpha) => {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
};

export function drawPart(part, variant = 0) {
  const [x0, y0, x1, y1] = part.box;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(2, Math.ceil((x1 - x0) * PX));
  canvas.height = Math.max(2, Math.ceil((y1 - y0) * PX));
  const ctx = canvas.getContext("2d");
  ctx.translate(-x0 * PX, y1 * PX);
  ctx.scale(PX, -PX);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  part.draw(ctx, variant);
  return canvas;
}

export function ell(ctx, x, y, rx, ry, rot = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(rx, 1e-4), Math.max(ry, 1e-4), rot, 0, Math.PI * 2);
}
export function poly(ctx, points, close = true) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  if (close) ctx.closePath();
}
// Smooth closed outline through points (quadratic midpoint spline).
export function blobPath(ctx, points) {
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const n = points.length;
  ctx.beginPath();
  const start = mid(points[n - 1], points[0]);
  ctx.moveTo(start[0], start[1]);
  for (let i = 0; i < n; i++) {
    const p = points[i];
    const m = mid(p, points[(i + 1) % n]);
    ctx.quadraticCurveTo(p[0], p[1], m[0], m[1]);
  }
  ctx.closePath();
}
export function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function ink(ctx, fill, lw = LW, stroke = INK) {
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (lw) {
    ctx.lineWidth = lw;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}
export function radial(ctx, x, y, r, stops) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}
export function linear(ctx, x0, y0, x1, y1, stops) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
}

// Light comes from the upper left across the whole game.
export function shaded(ctx, x, y, rx, ry, base, amount = 0.38) {
  return radial(ctx, x - rx * 0.4, y + ry * 0.45, Math.max(rx, ry) * 1.6, [
    [0, shade(base, amount)],
    [0.45, base],
    [1, shade(base, -amount)],
  ]);
}
export function gloss(ctx, x, y, rx, ry, alpha = 0.55, rot = -0.5) {
  ell(ctx, x, y, rx, ry, rot);
  ctx.fillStyle = radial(ctx, x, y, Math.max(rx, ry), [
    [0, `rgba(255,255,255,${alpha})`],
    [1, "rgba(255,255,255,0)"],
  ]);
  ctx.fill();
}
export function ball(ctx, x, y, rx, ry, base, opts = {}) {
  ell(ctx, x, y, rx, ry, opts.rot ?? 0);
  ink(ctx, shaded(ctx, x, y, rx, ry, base, opts.amount ?? 0.38), opts.lw ?? LW, opts.stroke ?? INK);
  if (opts.rim !== false) {
    // Bounce light on the lower right edge sells the volume.
    ctx.save();
    ell(ctx, x, y, rx, ry, opts.rot ?? 0);
    ctx.clip();
    ell(ctx, x + rx * 0.25, y - ry * 0.3, rx * 0.95, ry * 0.9);
    ctx.lineWidth = Math.min(rx, ry) * 0.12;
    ctx.strokeStyle = "rgba(255,255,230,0.13)";
    ctx.stroke();
    ctx.restore();
  }
  if (opts.spec !== false)
    gloss(ctx, x - rx * 0.38, y + ry * 0.45, rx * 0.34, ry * 0.2, opts.specAlpha ?? 0.6);
}

export function leafPath(ctx, x, y, angle, len, wid) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const P = (u, v) => [x + u * c - v * s, y + u * s + v * c];
  ctx.beginPath();
  ctx.moveTo(...P(0, 0));
  ctx.bezierCurveTo(...P(len * 0.25, wid * 1.1), ...P(len * 0.72, wid * 0.95), ...P(len, 0));
  ctx.bezierCurveTo(...P(len * 0.72, -wid * 0.95), ...P(len * 0.25, -wid * 1.1), ...P(0, 0));
  return P;
}
export function leaf(ctx, x, y, angle, len, wid, base, opts = {}) {
  const P = leafPath(ctx, x, y, angle, len, wid);
  const [tx, ty] = P(len, 0);
  const [sx, sy] = P(0, wid);
  ink(
    ctx,
    linear(ctx, x, y, tx, ty, [
      [0, shade(base, -0.28)],
      [0.55, base],
      [1, shade(base, 0.25)],
    ]),
    opts.lw ?? LW,
  );
  // Sun side of the leaf.
  ctx.save();
  leafPath(ctx, x, y, angle, len, wid);
  ctx.clip();
  ctx.fillStyle = linear(ctx, sx, sy, x, y, [
    [0, "rgba(255,255,220,0.28)"],
    [1, "rgba(255,255,220,0)"],
  ]);
  ctx.fill();
  ctx.restore();
  if (opts.vein !== false) {
    ctx.beginPath();
    ctx.moveTo(...P(len * 0.06, 0));
    ctx.quadraticCurveTo(...P(len * 0.5, wid * 0.12), ...P(len * 0.86, 0));
    ctx.lineWidth = LW * 0.55;
    ctx.strokeStyle = shade(base, -0.45);
    ctx.stroke();
  }
}

function tracePath(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  if (pts.length === 2) {
    ctx.lineTo(pts[1][0], pts[1][1]);
    return;
  }
  for (let i = 1; i < pts.length - 1; i++) {
    const m = [(pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2];
    ctx.quadraticCurveTo(pts[i][0], pts[i][1], m[0], m[1]);
  }
  const last = pts[pts.length - 1];
  ctx.lineTo(last[0], last[1]);
}
// A limb or stem: ink casing, body colour and a thin highlight.
export function tube(ctx, pts, width, base, opts = {}) {
  ctx.save();
  ctx.lineCap = opts.cap ?? "round";
  tracePath(ctx, pts);
  ctx.lineWidth = width + (opts.lw ?? LW) * 2;
  ctx.strokeStyle = opts.stroke ?? INK;
  ctx.stroke();
  tracePath(ctx, pts);
  ctx.lineWidth = width;
  ctx.strokeStyle = base;
  ctx.stroke();
  if (opts.shadow !== false) {
    ctx.translate(width * 0.18, -width * 0.12);
    tracePath(ctx, pts);
    ctx.lineWidth = width * 0.35;
    ctx.strokeStyle = rgba(shade(base, -0.5), 0.35);
    ctx.stroke();
    ctx.translate(-width * 0.38, width * 0.24);
    tracePath(ctx, pts);
    ctx.lineWidth = width * 0.22;
    ctx.strokeStyle = rgba(shade(base, 0.6), 0.45);
    ctx.stroke();
  }
  ctx.restore();
}
export function line(ctx, pts, width, color) {
  tracePath(ctx, pts);
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke();
}

export function eye(ctx, x, y, rx, ry, opts = {}) {
  ell(ctx, x, y, rx, ry, opts.rot ?? 0);
  ink(
    ctx,
    radial(ctx, x - rx * 0.3, y + ry * 0.35, Math.max(rx, ry) * 1.7, [
      [0, "#ffffff"],
      [0.65, opts.white ?? "#f4f4e8"],
      [1, opts.edge ?? "#bfc6ad"],
    ]),
    opts.lw ?? LW,
  );
  if (opts.pupil === 0) return;
  const pr = Math.min(rx, ry) * (opts.pupil ?? 0.52);
  const px = x + (opts.lookX ?? 0.25) * rx;
  const py = y + (opts.lookY ?? 0) * ry;
  ell(ctx, px, py, pr * 0.86, pr);
  ctx.fillStyle = opts.iris ?? "#15160e";
  ctx.fill();
  ell(ctx, px - pr * 0.32, py + pr * 0.38, pr * 0.32, pr * 0.32);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
}
export function brow(ctx, x1, y1, x2, y2, width = 0.03) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo((x1 + x2) / 2, Math.max(y1, y2) + width * 0.6, x2, y2);
  ctx.lineWidth = width;
  ctx.strokeStyle = INK;
  ctx.stroke();
}
export function smile(ctx, x, y, w, depth, width = LW) {
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y);
  ctx.quadraticCurveTo(x, y - depth, x + w / 2, y);
  ctx.lineWidth = width;
  ctx.strokeStyle = INK;
  ctx.stroke();
}
export function blush(ctx, x, y, r, color = "#ff8a7a", alpha = 0.35) {
  ell(ctx, x, y, r, r * 0.65);
  ctx.fillStyle = radial(ctx, x, y, r, [
    [0, rgba(color, alpha)],
    [1, rgba(color, 0)],
  ]);
  ctx.fill();
}
// Seeded noise keeps procedural detail identical between texture builds.
export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
