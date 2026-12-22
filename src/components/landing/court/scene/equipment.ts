import * as THREE from "three";
import { BACKBOARD_X, BADMINTON_CENTRES_Z, BADMINTON_NET, GOAL, RING, VOLLEY_NET } from "../geometry";
import type { SportId } from "../sports";

// Hall equipment at real sizes (metres). Hoops and goals are fixed in a real hall, so they
// always stand; volleyball and badminton nets rise out of the floor when their sport is chosen.

const WHITE = new THREE.MeshStandardMaterial({ color: 0xf2f4f7, roughness: 0.45, metalness: 0.1 });
const STEEL = new THREE.MeshStandardMaterial({ color: 0x9aa7b8, roughness: 0.35, metalness: 0.6 });
const ORANGE = new THREE.MeshStandardMaterial({ color: 0xf26a10, roughness: 0.35, metalness: 0.3 });
const NET_LINE = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 });

function cylinder(r: number, h: number, mat: THREE.Material) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 16), mat);
  mesh.castShadow = true;
  return mesh;
}

// ---------- Basketball hoop ----------

const NET_STRANDS = 12;
const NET_ROWS = 5;
const NET_DEPTH = 0.42;

/** Diamond-mesh net hanging from the ring. `pull` (0..1) stretches it down and narrows the bottom. */
function hoopNetPositions(pull: number, sway: number, out: Float32Array) {
  let i = 0;
  const point = (strand: number, row: number) => {
    const f = row / NET_ROWS;
    const depth = NET_DEPTH * (1 + 0.35 * pull) * f;
    const radius = RING.radius * (1 - f * (0.42 + 0.18 * pull));
    const angle = (strand / NET_STRANDS) * Math.PI * 2 + (row % 2) * (Math.PI / NET_STRANDS);
    return [Math.cos(angle) * radius + sway * f * 0.04, -depth, Math.sin(angle) * radius];
  };
  for (let row = 0; row < NET_ROWS; row++) {
    for (let s = 0; s < NET_STRANDS; s++) {
      const a = point(s, row);
      const b = point(s, row + 1);
      const c = point((s + (row % 2 ? 1 : NET_STRANDS - 1)) % NET_STRANDS, row + 1);
      out.set([...a, ...b, ...a, ...c], i);
      i += 12;
    }
  }
}

export class Hoop {
  readonly group = new THREE.Group();
  private readonly net: THREE.LineSegments;
  private readonly positions: Float32Array;

  constructor(side: 1 | -1) {
    const ringX = RING.x * side;
    const boardX = BACKBOARD_X * side;

    const board = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 1.05, 1.8),
      new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.1, transparent: true, opacity: 0.35 })
    );
    board.position.set(boardX + 0.015 * side, 2.9 + 0.525, 0);
    const frame = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(0.035, 1.05, 1.8)),
      new THREE.LineBasicMaterial({ color: 0xffffff })
    );
    frame.position.copy(board.position);
    const square = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.PlaneGeometry(0.59, 0.45)),
      new THREE.LineBasicMaterial({ color: 0xf39200 })
    );
    square.rotation.y = Math.PI / 2;
    square.position.set(boardX - 0.005 * side, 3.05 + 0.225, 0);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(RING.radius, 0.01, 10, 48), ORANGE);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(ringX, RING.y, 0);
    ring.castShadow = true;
    const neck = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.03, 0.05), ORANGE);
    neck.position.set(ringX + (RING.radius + 0.07) * side, RING.y, 0);

    // Stanchion behind the baseline with an arm out to the board.
    const baseX = (BACKBOARD_X + 1.2 + 1.1) * side;
    const pole = cylinder(0.09, 3.4, STEEL);
    pole.position.set(baseX, 1.7, 0);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(baseX - boardX), 0.12, 0.12), STEEL);
    arm.position.set((baseX + boardX) / 2, 3.3, 0);
    arm.castShadow = true;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.35, 1.1), STEEL);
    foot.position.set(baseX + 0.4 * side, 0.175, 0);
    foot.castShadow = true;

    this.positions = new Float32Array(NET_ROWS * NET_STRANDS * 12);
    hoopNetPositions(0, 0, this.positions);
    const netGeo = new THREE.BufferGeometry();
    netGeo.setAttribute("position", new THREE.BufferAttribute(this.positions, 3));
    this.net = new THREE.LineSegments(netGeo, NET_LINE);
    this.net.position.set(ringX, RING.y, 0);

    this.group.add(board, frame, square, ring, neck, pole, arm, foot, this.net);
  }

  setNet(pull: number, time: number) {
    hoopNetPositions(pull, Math.sin(time * 14) * pull, this.positions);
    (this.net.geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
  }
}

// ---------- Futsal goal ----------

const GOAL_COLS = 16;
const GOAL_ROWS = 10;

export class Goal {
  readonly group = new THREE.Group();
  private readonly back: THREE.LineSegments;
  private readonly base: Float32Array;

  constructor(side: 1 | -1) {
    const x = GOAL.x * side;
    const posts = [-GOAL.halfWidth, GOAL.halfWidth].map((z) => {
      const p = cylinder(0.04, GOAL.height, WHITE);
      p.position.set(x, GOAL.height / 2, z);
      return p;
    });
    const bar = cylinder(0.04, GOAL.halfWidth * 2, WHITE);
    bar.rotation.x = Math.PI / 2;
    bar.position.set(x, GOAL.height, 0);

    // Back panel of the net as a grid; its vertices get pushed out where the ball hits.
    const pts: number[] = [];
    const backX = x + GOAL.depth * side;
    for (let r = 0; r <= GOAL_ROWS; r++) {
      const y = (r / GOAL_ROWS) * GOAL.height;
      for (let c = 0; c < GOAL_COLS; c++) {
        const z0 = -GOAL.halfWidth + (c / GOAL_COLS) * GOAL.halfWidth * 2;
        const z1 = -GOAL.halfWidth + ((c + 1) / GOAL_COLS) * GOAL.halfWidth * 2;
        pts.push(backX, y, z0, backX, y, z1);
      }
    }
    for (let c = 0; c <= GOAL_COLS; c++) {
      const z = -GOAL.halfWidth + (c / GOAL_COLS) * GOAL.halfWidth * 2;
      for (let r = 0; r < GOAL_ROWS; r++) {
        pts.push(backX, (r / GOAL_ROWS) * GOAL.height, z, backX, ((r + 1) / GOAL_ROWS) * GOAL.height, z);
      }
    }
    this.base = new Float32Array(pts);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.base.slice(), 3));
    this.back = new THREE.LineSegments(geo, NET_LINE);

    // Roof and sides as simple outlines.
    const shell = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(GOAL.depth, GOAL.height, GOAL.halfWidth * 2)),
      NET_LINE
    );
    shell.position.set(x + (GOAL.depth / 2) * side, GOAL.height / 2, 0);

    this.group.add(...posts, bar, this.back, shell);
  }

  /** Bulge the back net around the ball's (y, z) by `pull` metres. */
  setNet(pull: number, ballY: number, ballZ: number) {
    const attr = this.back.geometry.getAttribute("position") as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let i = 0; i < arr.length; i += 3) {
      const dy = this.base[i + 1] - ballY;
      const dz = this.base[i + 2] - ballZ;
      const falloff = Math.exp(-(dy * dy + dz * dz) / 0.35);
      arr[i] = this.base[i] + 0.38 * pull * falloff;
    }
    attr.needsUpdate = true;
  }
}

// ---------- Volleyball and badminton nets ----------

function meshNet(width: number, band: number, top: number, cell: number) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 64;
  const g = c.getContext("2d");
  if (g) {
    g.strokeStyle = "rgba(20,20,20,0.9)";
    g.lineWidth = 2;
    const cols = Math.round(width / cell);
    const rows = Math.round(band / cell);
    for (let i = 0; i <= cols; i++) {
      g.beginPath();
      g.moveTo((i / cols) * 512, 0);
      g.lineTo((i / cols) * 512, 64);
      g.stroke();
    }
    for (let j = 0; j <= rows; j++) {
      g.beginPath();
      g.moveTo(0, (j / rows) * 64);
      g.lineTo(512, (j / rows) * 64);
      g.stroke();
    }
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, 512, 6);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(width, band),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, alphaTest: 0.05 })
  );
  mesh.rotation.y = Math.PI / 2;
  mesh.position.y = top - band / 2;
  return mesh;
}

function netWithPosts(halfWidth: number, top: number, band: number, cell: number, z = 0) {
  const g = new THREE.Group();
  const net = meshNet(halfWidth * 2, band, top, cell);
  net.position.z = z;
  const posts = [-1, 1].map((s) => {
    const p = cylinder(0.035, top + 0.08, STEEL);
    p.position.set(0, (top + 0.08) / 2, z + s * (halfWidth + 0.08));
    return p;
  });
  g.add(net, ...posts);
  return g;
}

/** Nets that rise when their sport is active. */
export class SportNets {
  private readonly nets: Partial<Record<SportId, THREE.Group>> = {};
  private readonly level: Partial<Record<SportId, number>> = {};
  readonly group = new THREE.Group();

  constructor() {
    const volley = netWithPosts(VOLLEY_NET.halfWidth, VOLLEY_NET.top, VOLLEY_NET.band, 0.1);
    const badminton = new THREE.Group();
    for (const z of BADMINTON_CENTRES_Z) {
      badminton.add(netWithPosts(BADMINTON_NET.halfWidth, BADMINTON_NET.top, BADMINTON_NET.band, 0.02, z));
    }
    this.nets.volleyball = volley;
    this.nets.badminton = badminton;
    for (const [sport, g] of Object.entries(this.nets) as [SportId, THREE.Group][]) {
      g.scale.y = 0.001;
      g.visible = false;
      this.level[sport] = 0;
      this.group.add(g);
    }
  }

  update(dt: number, active: SportId | null) {
    for (const [sport, g] of Object.entries(this.nets) as [SportId, THREE.Group][]) {
      const target = sport === active ? 1 : 0;
      const current = this.level[sport] ?? 0;
      const next = current + (target - current) * Math.min(1, dt * 5);
      this.level[sport] = Math.abs(next - target) < 0.002 ? target : next;
      g.visible = (this.level[sport] ?? 0) > 0.002;
      // Ease-out-back so the net settles with a slight overshoot as it rises.
      const t = this.level[sport] ?? 0;
      const back = 1 + 1.6 * Math.pow(t - 1, 3) + 0.6 * Math.pow(t - 1, 2);
      g.scale.y = Math.max(0.001, target ? back : t);
    }
  }
}
