import * as THREE from "three";
import { drawPart } from "./paint.js";
import { flatTextures } from "./props.js";

// Turns rig specs into Three.js hierarchies. Every node is a Group placed at
// its pivot, so animation is just rotation / position / scale on nodes.
// Textures are painted once per part and shared by every instance.

const partCanvases = new Map();
const partTextures = new Map();
const flat = new Map();

function finishTexture(texture) {
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 4;
  return texture;
}
function partCanvas(key, part, variant) {
  const id = key + "#" + variant;
  if (!partCanvases.has(id)) partCanvases.set(id, drawPart(part, variant));
  return partCanvases.get(id);
}
function partTexture(key, part, variant = 0) {
  const id = key + "#" + variant;
  if (!partTextures.has(id))
    partTextures.set(id, finishTexture(new THREE.CanvasTexture(partCanvas(key, part, variant))));
  return partTextures.get(id);
}
export function flatTexture(name) {
  if (!flat.has(name)) flat.set(name, finishTexture(new THREE.CanvasTexture(flatTextures[name]())));
  return flat.get(name);
}

export function buildRig(id, spec, opts = {}) {
  const root = new THREE.Group();
  const nodes = { root };
  const meshes = {};
  const materials = [];
  const glows = [];
  const parts = {};
  spec.nodes.forEach((node) => {
    const group = new THREE.Group();
    group.position.set(node.at[0], node.at[1], 0);
    group.userData.rest = { x: node.at[0], y: node.at[1] };
    nodes[node.name] = group;
  });
  spec.nodes.forEach((node, index) => {
    const group = nodes[node.name];
    (node.parent ? nodes[node.parent] : root).add(group);
    const order = (node.order ?? index) * 0.0016;
    if (node.part) {
      const [x0, y0, x1, y1] = node.part.box;
      const geometry = new THREE.PlaneGeometry(x1 - x0, y1 - y0);
      geometry.translate((x0 + x1) / 2, (y0 + y1) / 2, 0);
      const material = new THREE.MeshBasicMaterial({
        map: partTexture(id + ":" + node.name, node.part),
        transparent: true,
        depthWrite: false,
        opacity: opts.opacity ?? 1,
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.z = order;
      group.add(mesh);
      meshes[node.name] = mesh;
      materials.push(material);
      parts[node.name] = node.part;
    } else if (node.glow) {
      const material = new THREE.MeshBasicMaterial({
        map: flatTexture("glow"),
        color: node.glow.color,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        opacity: node.glow.opacity ?? 1,
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(node.glow.size, node.glow.size), material);
      mesh.position.z = order;
      mesh.userData.baseOpacity = node.glow.opacity ?? 1;
      group.add(mesh);
      meshes[node.name] = mesh;
      glows.push(material);
    }
  });
  root.scale.setScalar(spec.scale ?? 1);
  root.userData.baseScale = spec.scale ?? 1;
  return {
    root,
    nodes,
    meshes,
    materials,
    glows,
    setVariant(name, variant) {
      const mesh = meshes[name];
      if (mesh && parts[name]) mesh.material.map = partTexture(id + ":" + name, parts[name], variant);
    },
    setColor(color) {
      for (const material of materials) material.color.copy(color);
    },
    setOpacity(value) {
      for (const material of materials) material.opacity = value;
      for (const material of glows) material.opacity = Math.min(material.opacity, value);
    },
  };
}

// Paint the rest pose onto a 2D canvas (card art, drag ghosts, menus).
export function portrait(id, spec, size = 128, opts = {}) {
  const scale = spec.scale ?? 1;
  const placed = [];
  const at = {};
  for (const node of spec.nodes) at[node.name] = node;
  const worldPos = (node) => {
    let x = 0;
    let y = 0;
    for (let n = node; n; n = n.parent ? at[n.parent] : null) {
      x += n.at[0];
      y += n.at[1];
    }
    return [x * scale, y * scale];
  };
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  spec.nodes.forEach((node, index) => {
    if (!node.part || opts.skip?.includes(node.name)) return;
    const [x, y] = worldPos(node);
    const [x0, y0, x1, y1] = node.part.box.map((v) => v * scale);
    placed.push({ order: node.order ?? index, canvas: partCanvas(id + ":" + node.name, node.part, 0), x0: x + x0, y0: y + y0, x1: x + x1, y1: y + y1 });
    minX = Math.min(minX, x + x0);
    minY = Math.min(minY, y + y0);
    maxX = Math.max(maxX, x + x1);
    maxY = Math.max(maxY, y + y1);
  });
  placed.sort((a, b) => a.order - b.order);
  const span = Math.max(maxX - minX, maxY - minY);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const s = (size * (opts.fill ?? 0.92)) / span;
  const ox = size / 2 - ((minX + maxX) / 2) * s;
  const oy = size / 2 + ((minY + maxY) / 2) * s;
  for (const p of placed)
    ctx.drawImage(p.canvas, ox + p.x0 * s, oy - p.y1 * s, (p.x1 - p.x0) * s, (p.y1 - p.y0) * s);
  return canvas;
}

