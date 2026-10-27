import {
  INK, LW, ball, brow, ell, eye, gloss, ink, line, linear, poly, radial,
  rgba, rng, rrect, shade, shaded, tube, blobPath,
} from "./paint.js";

// Zombies share one skeleton facing left (-x): hips at y≈0.5, feet at 0.
// Wardrobes change the paint; `style` flags change the pose of the parts.

const wardrobes = {
  basic: { coat: "#7d5a37", shirt: "#e9dfc2", tie: "#b8402e", pants: "#4d6f93", skin: "#9fbb8c", shoe: "#5b3a20", seed: 11 },
  cone: { coat: "#6c6b3c", shirt: "#e4dcc0", tie: "#3f6fa0", pants: "#5a5f78", skin: "#a3bb8a", shoe: "#4a3221", seed: 17 },
  runner: { coat: "#cf4436", shirt: "#ffffff", tie: null, pants: "#c23e31", skin: "#a8bf8f", shoe: "#f4f4f0", seed: 23, sport: true },
  bucket: { coat: "#5d5146", shirt: "#d8d3bd", tie: "#477a3a", pants: "#3e4f63", skin: "#98b386", shoe: "#3d2a1c", seed: 31 },
  healer: { coat: "#eef4f1", shirt: "#bfe3d8", tie: null, pants: "#3e9381", skin: "#a6c193", shoe: "#ececec", seed: 41, medic: true },
  giant: { coat: "#8a7a62", shirt: "#8a7a62", tie: null, pants: "#3d516d", skin: "#8fa67d", shoe: "#4b3420", seed: 53, giant: true },
};

function leg(w, back) {
  const pants = back ? shade(w.pants, -0.22) : w.pants;
  const shoe = back ? shade(w.shoe, -0.18) : w.shoe;
  return {
    box: [-0.2, -0.58, 0.14, 0.05],
    draw(ctx) {
      const r = rng(w.seed + (back ? 7 : 3));
      poly(ctx, [[-0.075, 0.02], [0.075, 0.02], [0.065, -0.4], [0.04, -0.44], [0.0, -0.41], [-0.035, -0.45], [-0.07, -0.42]]);
      ink(ctx, linear(ctx, -0.08, 0, 0.08, 0, [[0, shade(pants, 0.18)], [1, shade(pants, -0.25)]]));
      if (w.sport) {
        line(ctx, [[0.035, 0.0], [0.03, -0.4]], 0.018, "#ffffff");
      } else if (r() > 0.4) {
        // Torn knee with a glimpse of skin.
        blobPath(ctx, [[-0.05, -0.22], [0.0, -0.18], [0.045, -0.24], [0.0, -0.29]]);
        ink(ctx, w.skin, LW * 0.6);
      }
      tube(ctx, [[0, -0.44], [0, -0.48]], 0.07, w.skin, { shadow: false });
      // Shoe pointing forward (left).
      ctx.beginPath();
      ctx.moveTo(0.06, -0.47);
      ctx.quadraticCurveTo(0.07, -0.55, 0.02, -0.555);
      ctx.lineTo(-0.15, -0.555);
      ctx.quadraticCurveTo(-0.19, -0.53, -0.14, -0.49);
      ctx.quadraticCurveTo(-0.06, -0.46, -0.03, -0.45);
      ctx.closePath();
      ink(ctx, linear(ctx, 0, -0.45, 0, -0.56, [[0, shade(shoe, 0.25)], [1, shade(shoe, -0.3)]]));
      line(ctx, [[-0.16, -0.548], [0.05, -0.548]], 0.016, shade(shoe, -0.55));
      if (w.sport) line(ctx, [[-0.08, -0.5], [-0.02, -0.53]], 0.014, "#d23b2f");
    },
  };
}

function torso(w) {
  if (w.giant) return giantTorso(w);
  return {
    box: [-0.28, -0.16, 0.28, 0.66],
    draw(ctx) {
      const r = rng(w.seed);
      const outline = [[-0.2, 0.5], [-0.17, -0.1], [-0.1, -0.06], [-0.04, -0.12], [0.04, -0.07], [0.12, -0.12], [0.19, -0.08], [0.22, 0.5], [0.1, 0.6], [-0.12, 0.6]];
      poly(ctx, outline);
      ink(ctx, linear(ctx, -0.2, 0.5, 0.22, -0.1, [[0, shade(w.coat, 0.22)], [0.5, w.coat], [1, shade(w.coat, -0.32)]]));
      // Shirt and tie.
      poly(ctx, [[-0.08, 0.6], [0.08, 0.6], [0.0, 0.22]]);
      ink(ctx, w.shirt, LW * 0.8);
      if (w.tie) {
        poly(ctx, [[-0.022, 0.56], [0.022, 0.56], [0.045, 0.32], [0.0, 0.25], [-0.045, 0.32]]);
        ink(ctx, linear(ctx, -0.04, 0, 0.04, 0, [[0, shade(w.tie, 0.2)], [1, shade(w.tie, -0.25)]]), LW * 0.8);
      }
      if (w.sport) {
        line(ctx, [[0, 0.58], [0, -0.08]], 0.012, "#5e1712");
        line(ctx, [[-0.17, 0.0], [0.19, 0.0]], 0.035, "#ffffff");
      }
      if (w.medic) {
        // Stethoscope and red cross badge.
        ctx.beginPath();
        ctx.moveTo(-0.07, 0.58);
        ctx.quadraticCurveTo(-0.12, 0.3, 0.0, 0.26);
        ctx.quadraticCurveTo(0.1, 0.3, 0.07, 0.58);
        ctx.lineWidth = 0.016;
        ctx.strokeStyle = "#3a4048";
        ctx.stroke();
        ell(ctx, 0.0, 0.25, 0.028, 0.028);
        ink(ctx, "#c8d0d6", LW * 0.6);
        rrect(ctx, 0.08, 0.3, 0.09, 0.09, 0.015);
        ink(ctx, "#ffffff", LW * 0.6);
        poly(ctx, [[0.115, 0.315], [0.135, 0.315], [0.135, 0.335], [0.155, 0.335], [0.155, 0.355], [0.135, 0.355], [0.135, 0.375], [0.115, 0.375], [0.115, 0.355], [0.095, 0.355], [0.095, 0.335], [0.115, 0.335]]);
        ctx.fillStyle = "#e03a3a";
        ctx.fill();
      }
      // Lapels.
      ctx.lineWidth = LW * 0.8;
      ctx.strokeStyle = rgba(shade(w.coat, -0.6), 0.8);
      poly(ctx, [[-0.08, 0.6], [-0.11, 0.42], [-0.03, 0.34]], false);
      ctx.stroke();
      poly(ctx, [[0.08, 0.6], [0.12, 0.42], [0.03, 0.34]], false);
      ctx.stroke();
      // Patch with stitches and a pocket.
      if (!w.sport) {
        const px = 0.06 + r() * 0.06;
        rrect(ctx, px, 0.06, 0.08, 0.08, 0.01);
        ink(ctx, shade(w.medic ? "#a7c5d6" : w.pants, 0.1), LW * 0.6);
        ctx.setLineDash([0.012, 0.012]);
        rrect(ctx, px + 0.01, 0.07, 0.06, 0.06, 0.008);
        ctx.lineWidth = 0.006;
        ctx.strokeStyle = "#f4ecd0";
        ctx.stroke();
        ctx.setLineDash([]);
        line(ctx, [[-0.16, 0.16], [-0.06, 0.16]], LW * 0.7, rgba(shade(w.coat, -0.6), 0.7));
      }
    },
  };
}

function giantTorso(w) {
  return {
    box: [-0.34, -0.16, 0.34, 0.7],
    draw(ctx) {
      blobPath(ctx, [[-0.27, 0.56], [-0.3, 0.2], [-0.22, -0.1], [0.22, -0.1], [0.29, 0.22], [0.27, 0.58], [0.0, 0.66]]);
      ink(ctx, shaded(ctx, 0, 0.3, 0.3, 0.4, w.skin, 0.3));
      // Ragged vest.
      poly(ctx, [[-0.22, 0.5], [-0.1, 0.62], [-0.06, 0.3], [0.06, 0.3], [0.1, 0.62], [0.24, 0.5], [0.22, -0.02], [0.12, 0.03], [0.04, -0.04], [-0.06, 0.02], [-0.16, -0.04], [-0.23, 0.0]]);
      ink(ctx, linear(ctx, -0.2, 0.5, 0.2, 0, [[0, shade(w.coat, 0.2)], [1, shade(w.coat, -0.35)]]));
      // Rope belt.
      line(ctx, [[-0.25, -0.06], [0.0, -0.09], [0.25, -0.05]], 0.05, "#a98a4a");
      for (let x = -0.22; x < 0.24; x += 0.05) line(ctx, [[x, -0.035], [x + 0.03, -0.11]], 0.008, "#6d5527");
      // Stitched scar.
      line(ctx, [[-0.02, 0.24], [0.04, 0.1]], 0.012, rgba("#3b2a1a", 0.7));
      for (const t of [0.2, 0.15, 0.11]) line(ctx, [[-0.01, t + 0.02], [0.04, t]], 0.007, rgba("#3b2a1a", 0.7));
    },
  };
}

function arm(w, back) {
  const coat = back ? shade(w.coat, -0.2) : w.coat;
  const skin = back ? shade(w.skin, -0.15) : w.skin;
  const sleeve = w.giant ? skin : w.sport ? coat : coat;
  if (w.sport) {
    // Runner pumps bent arms instead of reaching.
    return {
      box: [-0.2, -0.44, 0.1, 0.08],
      draw(ctx) {
        tube(ctx, [[0, 0], [0.0, -0.2]], 0.1, sleeve);
        line(ctx, [[-0.03, -0.02], [-0.03, -0.18]], 0.014, "#ffffff");
        tube(ctx, [[0.0, -0.2], [-0.1, -0.33]], 0.07, skin);
        ball(ctx, -0.12, -0.36, 0.05, 0.045, skin, { spec: false, rim: false });
      },
    };
  }
  return {
    box: [-0.58, -0.17, 0.09, 0.1],
    draw(ctx) {
      const thick = w.giant ? 0.13 : 0.105;
      tube(ctx, [[0, 0], [-0.14, -0.04], [-0.27, -0.06]], thick, sleeve);
      if (!w.giant) {
        // Ragged cuff.
        poly(ctx, [[-0.25, -0.005], [-0.3, -0.02], [-0.28, -0.05], [-0.31, -0.08], [-0.27, -0.11], [-0.24, -0.11]]);
        ink(ctx, shade(sleeve, -0.1), LW * 0.7);
      }
      tube(ctx, [[-0.28, -0.06], [-0.4, -0.08]], w.giant ? 0.1 : 0.072, skin);
      // Hand with dangling fingers.
      for (const [dx, dy, len] of [[-0.02, 0.02, 0.07], [0, -0.01, 0.08], [0.01, -0.04, 0.07]])
        tube(ctx, [[-0.45 + dx, -0.08 + dy], [-0.45 + dx - len * 0.7, -0.08 + dy - len * 0.7]], 0.026, skin, { shadow: false });
      ell(ctx, -0.445, -0.08, 0.055, 0.045);
      ink(ctx, shaded(ctx, -0.445, -0.08, 0.055, 0.045, skin));
    },
  };
}

function giantClubArm(w) {
  return {
    box: [-0.32, -0.6, 0.8, 0.78],
    draw(ctx) {
      // Telephone-pole club resting over the shoulder.
      ctx.save();
      ctx.translate(0.06, -0.38);
      ctx.rotate(-0.55);
      rrect(ctx, -0.06, -0.05, 0.12, 1.2, 0.05);
      ink(ctx, linear(ctx, -0.06, 0, 0.06, 0, [[0, "#b88a5a"], [0.5, "#946638"], [1, "#5e3b1c"]]));
      ctx.strokeStyle = "rgba(60,30,10,0.5)";
      ctx.lineWidth = LW * 0.6;
      for (const y of [0.25, 0.55, 0.85]) {
        ctx.beginPath();
        ctx.moveTo(-0.05, y);
        ctx.lineTo(0.05, y + 0.03);
        ctx.stroke();
      }
      ctx.restore();
      tube(ctx, [[0, 0], [0.02, -0.2]], 0.14, w.skin);
      tube(ctx, [[0.02, -0.2], [0.05, -0.36]], 0.11, w.skin);
      ball(ctx, 0.06, -0.39, 0.08, 0.07, w.skin, { spec: false });
    },
  };
}

function head(w) {
  return {
    box: [-0.31, -0.08, 0.28, 0.52],
    draw(ctx) {
      const r = rng(w.seed + 5);
      tube(ctx, [[0.01, -0.06], [0.0, 0.1]], 0.085, shade(w.skin, -0.15));
      ell(ctx, 0.17, 0.23, 0.045, 0.065);
      ink(ctx, shade(w.skin, -0.1));
      blobPath(ctx, [[-0.2, 0.32], [-0.13, 0.44], [0.05, 0.47], [0.19, 0.38], [0.2, 0.18], [0.1, 0.06], [-0.06, 0.05], [-0.19, 0.12]]);
      ink(ctx, shaded(ctx, 0, 0.26, 0.2, 0.21, w.skin, 0.32));
      // Mouth cavity with upper teeth (the jaw part covers the bottom).
      ell(ctx, -0.1, 0.13, 0.085, 0.045);
      ink(ctx, "#3d1612", LW * 0.8);
      rrect(ctx, -0.14, 0.13, 0.032, 0.035, 0.008);
      ink(ctx, "#f1ead0", LW * 0.5);
      rrect(ctx, -0.085, 0.135, 0.03, 0.03, 0.008);
      ink(ctx, "#f1ead0", LW * 0.5);
      // Nose bump and eye bags.
      ell(ctx, -0.205, 0.23, 0.03, 0.035);
      ink(ctx, shade(w.skin, -0.08), LW * 0.8);
      ctx.strokeStyle = rgba(shade(w.skin, -0.55), 0.6);
      ctx.lineWidth = LW * 0.6;
      ctx.beginPath();
      ctx.arc(-0.1, 0.26, 0.06, Math.PI * 1.15, Math.PI * 1.75);
      ctx.stroke();
      eye(ctx, -0.1, 0.31, 0.072, 0.075, { lookX: -0.45, lookY: -0.1, pupil: 0.22, white: "#f2f0d4", edge: "#c5c28e" });
      eye(ctx, 0.025, 0.32, 0.06, 0.064, { lookX: -0.4, lookY: 0.1, pupil: 0.24, white: "#f2f0d4", edge: "#c5c28e" });
      if (w.giant) {
        brow(ctx, -0.18, 0.38, -0.03, 0.34, 0.04);
        brow(ctx, -0.01, 0.35, 0.09, 0.39, 0.04);
      }
      // Wispy hair.
      if (!w.sport && !w.medic && !w.giant) {
        ctx.strokeStyle = "#2f3324";
        ctx.lineWidth = 0.012;
        for (let i = 0; i < 6; i++) {
          const x = -0.08 + i * 0.045;
          ctx.beginPath();
          ctx.moveTo(x, 0.44);
          ctx.quadraticCurveTo(x + (r() - 0.5) * 0.1, 0.52, x + (r() - 0.3) * 0.1, 0.5);
          ctx.stroke();
        }
      }
      // Stitches.
      line(ctx, [[0.09, 0.4], [0.15, 0.3]], 0.008, rgba("#2a2c1c", 0.7));
      for (const t of [0.0, 0.4, 0.8]) {
        const x = 0.09 + t * 0.06;
        const y = 0.4 - t * 0.1;
        line(ctx, [[x - 0.015, y - 0.012], [x + 0.015, y + 0.012]], 0.007, rgba("#2a2c1c", 0.7));
      }
    },
  };
}

function jaw(w) {
  return {
    box: [-0.22, -0.11, 0.06, 0.04],
    draw(ctx) {
      ctx.beginPath();
      ctx.moveTo(0.03, 0.01);
      ctx.quadraticCurveTo(-0.08, 0.02, -0.19, 0.0);
      ctx.quadraticCurveTo(-0.2, -0.06, -0.14, -0.08);
      ctx.quadraticCurveTo(-0.04, -0.09, 0.03, -0.04);
      ctx.closePath();
      ink(ctx, linear(ctx, 0, 0.02, 0, -0.09, [[0, w.skin], [1, shade(w.skin, -0.3)]]));
      rrect(ctx, -0.15, -0.005, 0.03, 0.03, 0.008);
      ink(ctx, "#ece4c4", LW * 0.5);
      rrect(ctx, -0.07, -0.005, 0.028, 0.025, 0.008);
      ink(ctx, "#ece4c4", LW * 0.5);
    },
  };
}

// ---- headgear (armour has three wear states) --------------------------------

const cone = {
  box: [-0.24, -0.1, 0.22, 0.5],
  variants: 3,
  draw(ctx, wear) {
    ctx.save();
    ctx.rotate(0.12);
    const top = wear === 2 ? 0.3 : 0.44;
    poly(ctx, wear === 2
      ? [[-0.15, -0.02], [-0.05, top], [0.0, top - 0.04], [0.05, top + 0.02], [0.15, -0.02]]
      : [[-0.15, -0.02], [-0.015, top], [0.015, top], [0.15, -0.02]]);
    ink(ctx, linear(ctx, -0.15, 0, 0.15, 0, [[0, "#ffb25a"], [0.45, "#f7811f"], [1, "#b44b0e"]]));
    ctx.save();
    ctx.clip();
    for (const y of [0.12, 0.26]) {
      ctx.fillStyle = "rgba(255,248,230,0.92)";
      ctx.fillRect(-0.2, y, 0.4, 0.05);
    }
    if (wear >= 1) {
      line(ctx, [[0.05, 0.4], [0.0, 0.3], [0.06, 0.22], [0.01, 0.12]], LW * 0.7, INK);
      ell(ctx, -0.06, 0.18, 0.035, 0.025);
      ctx.fillStyle = "rgba(90,30,0,0.5)";
      ctx.fill();
    }
    ctx.restore();
    rrect(ctx, -0.2, -0.06, 0.4, 0.06, 0.02);
    ink(ctx, linear(ctx, 0, 0, 0, -0.06, [[0, "#f7811f"], [1, "#9b3e0b"]]));
    ctx.restore();
  },
};

const bucket = {
  box: [-0.26, -0.16, 0.26, 0.34],
  variants: 3,
  draw(ctx, wear) {
    ctx.save();
    ctx.rotate(0.1);
    const pts = wear === 2
      ? [[-0.2, -0.1], [-0.15, 0.22], [-0.04, 0.25], [0.02, 0.19], [0.15, 0.24], [0.2, -0.1]]
      : [[-0.2, -0.1], [-0.15, 0.25], [0.15, 0.25], [0.2, -0.1]];
    poly(ctx, pts);
    ink(ctx, linear(ctx, -0.2, 0, 0.2, 0, [[0, "#e4ecf2"], [0.3, "#aebccb"], [0.75, "#6f7f90"], [1, "#4c5866"]]));
    ctx.save();
    ctx.clip();
    for (const y of [0.02, 0.14]) line(ctx, [[-0.25, y], [0.25, y]], 0.012, "rgba(60,70,80,0.45)");
    if (wear >= 1) {
      ell(ctx, -0.07, 0.08, 0.05, 0.035);
      ctx.fillStyle = "rgba(40,50,60,0.45)";
      ctx.fill();
      ell(ctx, 0.08, 0.17, 0.035, 0.025);
      ctx.fill();
    }
    if (wear >= 2) {
      ell(ctx, 0.05, -0.02, 0.05, 0.03);
      ctx.fill();
      line(ctx, [[-0.12, 0.2], [-0.08, 0.1]], LW * 0.6, INK);
    }
    ctx.restore();
    rrect(ctx, -0.23, -0.13, 0.46, 0.05, 0.02);
    ink(ctx, linear(ctx, 0, -0.08, 0, -0.13, [[0, "#c8d3dd"], [1, "#5b6774"]]));
    gloss(ctx, -0.1, 0.16, 0.035, 0.07, 0.6, 0.1);
    ctx.restore();
  },
};

const headband = {
  box: [-0.24, -0.12, 0.24, 0.02],
  draw(ctx) {
    ctx.beginPath();
    ctx.moveTo(-0.21, -0.075);
    ctx.quadraticCurveTo(0, -0.02, 0.21, -0.06);
    ctx.lineTo(0.2, -0.1);
    ctx.quadraticCurveTo(0, -0.06, -0.2, -0.115);
    ctx.closePath();
    ink(ctx, "#ffffff", LW * 0.8);
    line(ctx, [[-0.2, -0.095], [0.2, -0.08]], 0.012, "#d23b2f");
    // Flying knot tails.
    poly(ctx, [[0.2, -0.07], [0.28, -0.04], [0.27, -0.09]]);
    ink(ctx, "#ffffff", LW * 0.7);
  },
};

const nurseCap = {
  box: [-0.22, -0.06, 0.22, 0.17],
  draw(ctx) {
    poly(ctx, [[-0.17, -0.03], [-0.13, 0.12], [0.13, 0.12], [0.17, -0.03]]);
    ink(ctx, linear(ctx, 0, 0.12, 0, -0.03, [[0, "#ffffff"], [1, "#cfdad6"]]));
    poly(ctx, [[-0.015, 0.02], [0.015, 0.02], [0.015, 0.04], [0.035, 0.04], [0.035, 0.07], [0.015, 0.07], [0.015, 0.09], [-0.015, 0.09], [-0.015, 0.07], [-0.035, 0.07], [-0.035, 0.04], [-0.015, 0.04]]);
    ctx.fillStyle = "#e23b3b";
    ctx.fill();
  },
};

const headgear = { cone, bucket, runner: headband, healer: nurseCap };

export function armorPart(type) {
  return headgear[type];
}

export function zombieRig(type) {
  const w = wardrobes[type];
  const nodes = [
    { name: "legBack", at: [0.06, 0.5], part: leg(w, true) },
    { name: "armBack", parent: "torso", at: [0.09, 0.52], part: arm(w, true), order: 1 },
    { name: "legFront", at: [-0.05, 0.5], part: leg(w, false) },
    { name: "torso", at: [0, 0.47], part: torso(w) },
    { name: "head", parent: "torso", at: [-0.03, w.giant ? 0.62 : 0.58], part: head(w) },
    { name: "jaw", parent: "head", at: [-0.02, 0.12], part: jaw(w) },
  ];
  if (headgear[type]) nodes.push({ name: "hat", parent: "head", at: [0.0, 0.42], part: headgear[type] });
  nodes.push({
    name: "armFront",
    parent: "torso",
    at: w.giant ? [-0.16, 0.5] : [-0.09, 0.5],
    part: w.giant ? giantClubArm(w) : arm(w, false),
  });
  return { scale: w.giant ? 1.5 : 1, nodes };
}

export const zombieStyles = Object.fromEntries(
  Object.entries(wardrobes).map(([type, w]) => [type, { sport: !!w.sport, giant: !!w.giant, medic: !!w.medic }]),
);
