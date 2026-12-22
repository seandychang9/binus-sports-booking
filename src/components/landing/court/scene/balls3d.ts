import * as THREE from "three";
import type { SportId } from "../sports";

// Procedural ball textures. Each texel is mapped back to its direction on the sphere
// (matching THREE.SphereGeometry's UVs) and coloured by the ball's real panel layout.

type Rgb = [number, number, number];
type Shader = (x: number, y: number, z: number) => Rgb;

const W = 1024;
const H = 512;

function paintSphere(shader: Shader): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable for ball textures");
  const img = ctx.createImageData(W, H);
  for (let py = 0; py < H; py++) {
    const theta = ((py + 0.5) / H) * Math.PI;
    const st = Math.sin(theta);
    const y = Math.cos(theta);
    for (let px = 0; px < W; px++) {
      const phi = ((px + 0.5) / W) * Math.PI * 2;
      const [r, g, b] = shader(-Math.cos(phi) * st, y, Math.sin(phi) * st);
      const i = (py * W + px) * 4;
      img.data[i] = r;
      img.data[i + 1] = g;
      img.data[i + 2] = b;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// Cheap hash noise for leather grain.
const grain = (x: number, y: number, z: number) => {
  const n = Math.sin(x * 412.3 + y * 921.7 + z * 173.9) * 43758.5453;
  return n - Math.floor(n);
};

const basketballShader: Shader = (x, y, z) => {
  const seam = 0.011;
  const onSeam =
    Math.abs(y) < seam || // equator
    Math.abs(z) < seam || // great circle through the poles
    Math.abs(Math.abs(x) - 0.62) < seam * 1.1; // the two curved panels
  if (onSeam) return [26, 14, 8];
  const g = 0.9 + grain(x, y, z) * 0.12;
  return [Math.min(255, 214 * g), Math.min(255, 104 * g), Math.min(255, 32 * g)];
};

// Truncated icosahedron: pentagon faces sit on icosahedron vertices, hexagons on its face centres.
const PHI = (1 + Math.sqrt(5)) / 2;
const norm = (v: number[]) => {
  const l = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / l, v[1] / l, v[2] / l];
};
const PENTAGONS: number[][] = [];
for (const a of [-1, 1]) for (const b of [-1, 1]) {
  PENTAGONS.push(norm([0, a, b * PHI]), norm([a, b * PHI, 0]), norm([b * PHI, 0, a]));
}
const HEXAGONS: number[][] = [];
for (const a of [-1, 1]) for (const b of [-1, 1]) {
  for (const c of [-1, 1]) HEXAGONS.push(norm([a, b, c]));
  HEXAGONS.push(norm([0, a / PHI, b * PHI]), norm([a / PHI, b * PHI, 0]), norm([b * PHI, 0, a / PHI]));
}
// Face plane distances (edge length 1): a ray hits the face with the largest dot / distance.
const D_PENT = 2.2270;
const D_HEX = 2.1029;

const futsalShader: Shader = (x, y, z) => {
  let best = -Infinity;
  let second = -Infinity;
  let pent = false;
  const visit = (n: number[], d: number, isPent: boolean) => {
    const s = (x * n[0] + y * n[1] + z * n[2]) / d;
    if (s > best) {
      second = best;
      best = s;
      pent = isPent;
    } else if (s > second) second = s;
  };
  PENTAGONS.forEach((n) => visit(n, D_PENT, true));
  HEXAGONS.forEach((n) => visit(n, D_HEX, false));
  if (best - second < 0.0022) return [70, 70, 74]; // stitching
  return pent ? [24, 26, 30] : [246, 246, 242];
};

const Y: Rgb = [240, 190, 40];
const B: Rgb = [28, 86, 170];
const Wt: Rgb = [244, 241, 232];
const VOLLEY_STRIPES: Record<"x" | "y" | "z", Rgb[]> = { x: [B, Y, B], y: [Y, Wt, Y], z: [Wt, B, Wt] };

const volleyballShader: Shader = (x, y, z) => {
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  const az = Math.abs(z);
  // Three panels per cube face, stripes turned 90° on each axis so they interlock.
  let axis: "x" | "y" | "z";
  let s: number;
  let top: number;
  let next: number;
  if (ax >= ay && ax >= az) {
    axis = "x";
    s = y / ax;
    top = ax;
    next = Math.max(ay, az);
  } else if (ay >= az) {
    axis = "y";
    s = z / ay;
    top = ay;
    next = Math.max(ax, az);
  } else {
    axis = "z";
    s = x / az;
    top = az;
    next = Math.max(ax, ay);
  }
  if (top - next < 0.012 || Math.abs(Math.abs(s) - 1 / 3) < 0.012) return [120, 110, 92];
  const stripe = s < -1 / 3 ? 0 : s < 1 / 3 ? 1 : 2;
  const g = 0.95 + grain(x, y, z) * 0.06;
  const c = VOLLEY_STRIPES[axis][stripe];
  return [c[0] * g, c[1] * g, c[2] * g];
};

const RADIUS: Record<Exclude<SportId, "badminton">, number> = {
  basketball: 0.12,
  futsal: 0.1,
  volleyball: 0.105,
};

let cachedPebbleMaps: { bumpMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } | null = null;

/**
 * Tileable procedural pebble grain maps for the basketball leather so specular glare
 * breaks up cleanly into a realistic matte pebbled finish (effective roughness ~0.78–0.86).
 */
export function createBasketballPebbleMaps(): {
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} | null {
  if (cachedPebbleMaps) return cachedPebbleMaps;
  if (typeof document === "undefined") return null;

  const size = 512;
  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext("2d")!;

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext("2d")!;

  // Matte base valleys
  bctx.fillStyle = "rgb(70,70,70)";
  bctx.fillRect(0, 0, size, size);
  rctx.fillStyle = "rgb(252,252,252)";
  rctx.fillRect(0, 0, size, size);

  const cols = 32;
  const rows = 32;
  const stepX = size / cols;
  const stepY = size / rows;

  const hash = (ix: number, iy: number, seed: number) => {
    const s = Math.sin(ix * 127.1 + iy * 311.7 + seed * 74.7) * 43758.5453;
    return s - Math.floor(s);
  };

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const stagger = (row % 2) * (stepX * 0.5);
      const jx = (hash(col, row, 1) - 0.5) * stepX * 0.24;
      const jy = (hash(col, row, 2) - 0.5) * stepY * 0.24;
      const cx = col * stepX + stagger + stepX * 0.5 + jx;
      const cy = row * stepY + stepY * 0.5 + jy;
      const r = stepX * (0.37 + hash(col, row, 3) * 0.08);
      const peak = Math.round(215 + hash(col, row, 4) * 35);
      const crownRough = Math.round(230 + hash(col, row, 5) * 14);

      // Wrap across tile edges so RepeatWrapping stays seamless.
      for (const ox of [-size, 0, size]) {
        for (const oy of [-size, 0, size]) {
          const px = cx + ox;
          const py = cy + oy;
          if (px + r < 0 || px - r > size || py + r < 0 || py - r > size) continue;

          const bg = bctx.createRadialGradient(px, py, r * 0.12, px, py, r);
          bg.addColorStop(0, `rgb(${peak},${peak},${peak})`);
          bg.addColorStop(0.65, `rgb(${Math.round(peak * 0.72)},${Math.round(peak * 0.72)},${Math.round(peak * 0.72)})`);
          bg.addColorStop(1, "rgba(70,70,70,0)");
          bctx.fillStyle = bg;
          bctx.beginPath();
          bctx.arc(px, py, r, 0, Math.PI * 2);
          bctx.fill();

          const rg = rctx.createRadialGradient(px, py, 0, px, py, r);
          rg.addColorStop(0, `rgb(${crownRough},${crownRough},${crownRough})`);
          rg.addColorStop(0.85, "rgb(248,248,248)");
          rg.addColorStop(1, "rgba(252,252,252,0)");
          rctx.fillStyle = rg;
          rctx.beginPath();
          rctx.arc(px, py, r, 0, Math.PI * 2);
          rctx.fill();
        }
      }
    }
  }

  const setup = (canvas: HTMLCanvasElement) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
    tex.anisotropy = 4;
    tex.userData.shared = true;
    return tex;
  };

  cachedPebbleMaps = {
    bumpMap: setup(bumpCanvas),
    roughnessMap: setup(roughCanvas),
  };
  return cachedPebbleMaps;
}

function sphere(sport: Exclude<SportId, "badminton">, shader: Shader, roughness: number) {
  const matOpts: THREE.MeshStandardMaterialParameters = {
    map: paintSphere(shader),
    roughness,
    metalness: 0,
  };
  if (sport === "basketball") {
    const pebbleMaps = createBasketballPebbleMaps();
    if (pebbleMaps) {
      matOpts.bumpMap = pebbleMaps.bumpMap;
      matOpts.bumpScale = 0.006;
      matOpts.roughnessMap = pebbleMaps.roughnessMap;
    }
    matOpts.roughness = 0.86;
    matOpts.envMapIntensity = 0.35;
  }
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(RADIUS[sport], 64, 32),
    new THREE.MeshStandardMaterial(matOpts)
  );
  mesh.castShadow = true;
  return mesh;
}

function paintCorkTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext("2d")!;
  // Warm crisp white cork matching reference illustration
  const grad = ctx.createLinearGradient(0, 0, 0, c.height);
  grad.addColorStop(0, "#f7f5f0");
  grad.addColorStop(0.75, "#f3efe6");
  grad.addColorStop(1, "#e2ddd2");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 420; i++) {
    const x = (Math.sin(i * 91.3) * 0.5 + 0.5) * c.width;
    const y = (Math.sin(i * 47.9) * 0.5 + 0.5) * c.height;
    const w = 1.5 + (i % 3);
    ctx.fillStyle = i % 3 === 0 ? "rgba(180,170,156,0.16)" : "rgba(255,255,255,0.28)";
    ctx.fillRect(x, y, w, 1.5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function paintFeatherVaneTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  const body = ctx.createLinearGradient(0, 256, 0, 0);
  body.addColorStop(0, "#eef2f6");
  body.addColorStop(0.35, "#f9fafb");
  body.addColorStop(1, "#ffffff");
  ctx.fillStyle = body;
  ctx.fillRect(0, 0, 128, 256);

  // Subtle feather barb lines on both sides of central rachis
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 1.6;
  for (let y = 18; y < 248; y += 8) {
    ctx.beginPath();
    ctx.moveTo(64, y);
    ctx.lineTo(10, y - 16);
    ctx.moveTo(64, y);
    ctx.lineTo(118, y - 16);
    ctx.stroke();
  }

  // Crisp dark ink-slate contour rim along outer vane silhouette
  ctx.strokeStyle = "#1e293b";
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 122, 250);

  // Center rachis spine
  ctx.fillStyle = "#94a3b8";
  ctx.fillRect(61.5, 0, 5, 256);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function paintInnerConeAoTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  // Deep charcoal-black lower skirt shadow fading cleanly before the scalloped tips
  const grad = ctx.createLinearGradient(0, 256, 0, 0);
  grad.addColorStop(0, "rgba(15, 23, 42, 0.98)");
  grad.addColorStop(0.52, "rgba(15, 23, 42, 0.96)");
  grad.addColorStop(0.78, "rgba(30, 41, 59, 0.42)");
  grad.addColorStop(1, "rgba(30, 41, 59, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * High-contrast hero 3D shuttlecock matching the reference illustration:
 * rounded warm-white cork, crimson-red collar band with dark trim seams,
 * dark lower skirt gaps with crisp horizontal white stitching ring, and
 * 14 broad overlapping scalloped white feathers centered vertically at origin.
 */
export function createHeroShuttlecock(): THREE.Group {
  const outer = new THREE.Group();
  const inner = new THREE.Group();

  const corkMat = new THREE.MeshStandardMaterial({
    color: 0xf7f5f0,
    map: paintCorkTexture(),
    roughness: 0.78,
    metalness: 0.0,
    envMapIntensity: 0.35,
  });
  const redBandMat = new THREE.MeshStandardMaterial({
    color: 0xd9232e,
    emissive: 0x3b0509,
    emissiveIntensity: 0.16,
    roughness: 0.44,
    metalness: 0.02,
    envMapIntensity: 0.4,
  });
  const charcoalTrimMat = new THREE.MeshStandardMaterial({
    color: 0x141923,
    roughness: 0.72,
    metalness: 0.04,
    envMapIntensity: 0.28,
  });
  const quillMat = new THREE.MeshStandardMaterial({
    color: 0xf5f5f4,
    roughness: 0.65,
    metalness: 0.0,
    envMapIntensity: 0.35,
  });
  const vaneMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: paintFeatherVaneTexture(),
    roughness: 0.7,
    metalness: 0.0,
    envMapIntensity: 0.38,
    side: THREE.DoubleSide,
  });
  const whiteStitchMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    emissive: 0x2a3441,
    emissiveIntensity: 0.14,
    roughness: 0.58,
    metalness: 0.0,
    envMapIntensity: 0.32,
  });

  // 1. Rounded white cork dome + shoulder
  const corkDome = new THREE.Mesh(
    new THREE.SphereGeometry(0.0126, 28, 16, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
    corkMat
  );
  const corkShoulder = new THREE.Mesh(
    new THREE.CylinderGeometry(0.013, 0.0126, 0.0048, 28),
    corkMat
  );
  corkShoulder.position.y = 0.0024;

  // 2. Crisp dark trim + vivid crimson-red collar band + top dark trim
  const lowerTrim = new THREE.Mesh(new THREE.CylinderGeometry(0.0131, 0.013, 0.0014, 28), charcoalTrimMat);
  lowerTrim.position.y = 0.0055;

  const redCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.0135, 0.013, 0.0068, 28), redBandMat);
  redCollar.position.y = 0.0096;

  const upperTrim = new THREE.Mesh(new THREE.CylinderGeometry(0.0136, 0.0135, 0.0014, 28), charcoalTrimMat);
  upperTrim.position.y = 0.0137;

  inner.add(corkDome, corkShoulder, lowerTrim, redCollar, upperTrim);

  // 3. 14 broad overlapping scalloped white feathers + visible bright white stems
  const quillLen = 0.0165;
  const bladeStart = 0.028;
  const bladeLen = 0.07;

  const vaneShape = new THREE.Shape();
  vaneShape.moveTo(-0.0022, bladeStart);
  vaneShape.quadraticCurveTo(-0.0068, bladeStart + 0.018, -0.0078, bladeLen - 0.008);
  vaneShape.quadraticCurveTo(-0.0045, bladeLen + 0.0045, 0.0, bladeLen + 0.0055);
  vaneShape.quadraticCurveTo(0.0048, bladeLen + 0.0042, 0.0076, bladeLen - 0.0085);
  vaneShape.quadraticCurveTo(0.0065, bladeStart + 0.018, 0.0022, bladeStart);
  vaneShape.closePath();

  const vaneGeo = new THREE.ShapeGeometry(vaneShape, 12);
  const posAttr = vaneGeo.attributes.position;
  const uvs = new Float32Array(posAttr.count * 2);
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vy = posAttr.getY(i);
    uvs[i * 2] = THREE.MathUtils.clamp((vx + 0.0078) / 0.0156, 0, 1);
    uvs[i * 2 + 1] = THREE.MathUtils.clamp((vy - bladeStart) / (bladeLen + 0.0055 - bladeStart), 0, 1);
  }
  vaneGeo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));

  const spineGeo = new THREE.CylinderGeometry(0.00072, 0.00095, quillLen + (bladeLen - bladeStart), 8);
  spineGeo.translate(0, 0.0145 + (quillLen + (bladeLen - bladeStart)) * 0.5, 0);

  const count = 14;
  const collarBaseY = 0.014;
  const collarRadius = 0.012;
  const flareRad = THREE.MathUtils.degToRad(20);
  const twistRad = THREE.MathUtils.degToRad(12);

  for (let i = 0; i < count; i++) {
    const theta = (i / count) * Math.PI * 2;
    const holder = new THREE.Group();
    holder.rotation.y = theta;

    const pivot = new THREE.Group();
    pivot.position.set(collarRadius, collarBaseY, 0);
    pivot.rotation.z = -flareRad;
    pivot.rotation.y = Math.PI / 2 + twistRad;

    const spine = new THREE.Mesh(spineGeo, quillMat);
    const vane = new THREE.Mesh(vaneGeo, vaneMat);
    vane.position.z = 0.00045;

    spine.castShadow = true;
    vane.castShadow = true;
    pivot.add(spine, vane);
    holder.add(pivot);
    inner.add(holder);
  }

  // 4. Deep dark charcoal inner skirt cone behind stems for crisp stem contrast
  const aoCone = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.0112, 0.052, 32, 1, true),
    new THREE.MeshStandardMaterial({
      map: paintInnerConeAoTexture(),
      transparent: true,
      depthWrite: false,
      roughness: 0.9,
      metalness: 0.0,
      side: THREE.DoubleSide,
    })
  );
  aoCone.position.y = collarBaseY + 0.026;
  inner.add(aoCone);

  // 5. Crisp horizontal white stitching ring across dark lower skirt + collar seam ring
  const baseSeam = new THREE.Mesh(new THREE.TorusGeometry(0.0136, 0.0007, 10, 32), charcoalTrimMat);
  baseSeam.rotation.x = Math.PI / 2;
  baseSeam.position.y = 0.015;
  inner.add(baseSeam);

  const whiteStitch = new THREE.Mesh(new THREE.TorusGeometry(0.0176, 0.00095, 10, 32), whiteStitchMat);
  whiteStitch.rotation.x = Math.PI / 2;
  whiteStitch.position.y = 0.0255;
  whiteStitch.castShadow = true;
  inner.add(whiteStitch);

  for (const m of [corkDome, corkShoulder, lowerTrim, redCollar, upperTrim]) {
    m.castShadow = true;
  }

  // Center vertically inside outer wrapper so 360-degree horizontal spin stays balanced at (0, 0, 0).
  inner.position.y = -0.078;
  inner.scale.setScalar(2.2);
  outer.add(inner);
  outer.updateMatrixWorld(true);
  return outer;
}

export function createBallObject(sport: SportId): THREE.Object3D {
  switch (sport) {
    case "basketball":
      return sphere("basketball", basketballShader, 0.84);
    case "futsal":
      return sphere("futsal", futsalShader, 0.32);
    case "volleyball":
      return sphere("volleyball", volleyballShader, 0.5);
    case "badminton":
      return createHeroShuttlecock();
  }
}

export function disposeObject(obj: THREE.Object3D) {
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry.dispose();
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      for (const m of mats) {
        const std = m as THREE.MeshStandardMaterial;
        for (const tex of [std.map, std.bumpMap, std.roughnessMap, std.normalMap]) {
          if (tex && !tex.userData?.shared) tex.dispose();
        }
        m.dispose();
      }
    }
  });
}
