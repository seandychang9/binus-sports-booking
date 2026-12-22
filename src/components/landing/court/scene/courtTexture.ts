import * as THREE from "three";
import { PAINT_ORDER, lineState } from "../CourtFloor";
import { COURT_LINES, PLAN_H, PLAN_W } from "../geometry";
import { SPORT_COLOR, type SportId } from "../sports";

// The hall floor as a canvas texture: navy planks plus every sport's lines from geometry.ts.
// Redrawn only while a line's opacity or draw-in progress is still moving.

const SCALE = 2.4; // texture px per plan px
const TARGET_OPACITY = { idle: 0.5, off: 0.09, preview: 0.9, on: 1 } as const;

interface LineSet {
  paths: { path: Path2D; length: number }[];
  opacity: number;
  draw: number; // 0..1 draw-in progress, only animates when a sport becomes active
}

function measure(d: string): number {
  const el = document.createElementNS("http://www.w3.org/2000/svg", "path");
  el.setAttribute("d", d);
  return el.getTotalLength();
}

export class CourtTexture {
  readonly texture: THREE.CanvasTexture;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly planks: HTMLCanvasElement;
  private readonly sets: Record<SportId, LineSet>;
  private lastActive: SportId | null = null;
  private dirty = true;

  constructor() {
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(PLAN_W * SCALE);
    canvas.height = Math.round(PLAN_H * SCALE);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("2D canvas unavailable for the court texture");
    this.ctx = ctx;
    this.planks = this.paintPlanks(canvas.width, canvas.height);
    this.sets = Object.fromEntries(
      PAINT_ORDER.map((sport) => [
        sport,
        {
          paths: COURT_LINES[sport].map((d) => ({ path: new Path2D(d), length: measure(d) })),
          opacity: TARGET_OPACITY.idle,
          draw: 1,
        },
      ])
    ) as Record<SportId, LineSet>;
    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
  }

  private paintPlanks(w: number, h: number): HTMLCanvasElement {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const g = c.getContext("2d");
    if (!g) return c;
    g.fillStyle = "#0b3d66";
    g.fillRect(0, 0, w, h);
    const plank = 22 * SCALE;
    for (let y = 0, row = 0; y < h; y += plank, row++) {
      // Slight per-board tone shift reads as wood without a photo texture.
      g.fillStyle = `rgba(255,255,255,${0.012 + ((row * 37) % 5) * 0.006})`;
      g.fillRect(0, y, w, plank);
      g.fillStyle = "rgba(4,30,54,0.55)";
      g.fillRect(0, y + plank - 2, w, 2);
      for (let x = ((row * 263) % 420) * SCALE; x < w; x += 430 * SCALE) {
        g.fillRect(x, y, 2, plank);
      }
    }
    const glow = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w * 0.6);
    glow.addColorStop(0, "rgba(58,160,230,0.22)");
    glow.addColorStop(1, "rgba(58,160,230,0)");
    g.fillStyle = glow;
    g.fillRect(0, 0, w, h);
    return c;
  }

  /** Ease toward the target state; returns true while anything is still moving. */
  update(dt: number, active: SportId | null, preview: SportId | null): boolean {
    if (active !== this.lastActive) {
      if (active) this.sets[active].draw = 0;
      this.lastActive = active;
    }
    let moving = false;
    for (const sport of PAINT_ORDER) {
      const set = this.sets[sport];
      const target = TARGET_OPACITY[lineState(sport, active, preview)];
      const next = set.opacity + (target - set.opacity) * Math.min(1, dt * 7);
      const draw = Math.min(1, set.draw + dt / 1.1);
      if (Math.abs(next - set.opacity) > 0.002 || draw !== set.draw) moving = true;
      set.opacity = Math.abs(target - next) < 0.002 ? target : next;
      set.draw = draw;
    }
    if (moving || this.dirty) {
      this.paint(active);
      this.texture.needsUpdate = true;
      this.dirty = false;
    }
    return moving;
  }

  private paint(active: SportId | null) {
    const { ctx } = this;
    ctx.drawImage(this.planks, 0, 0);
    ctx.save();
    ctx.scale(SCALE, SCALE);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const sport of PAINT_ORDER) {
      const set = this.sets[sport];
      const on = sport === active;
      ctx.globalAlpha = set.opacity;
      ctx.strokeStyle = SPORT_COLOR[sport];
      ctx.lineWidth = on ? 2.6 : 2;
      ctx.shadowColor = on ? SPORT_COLOR[sport] : "transparent";
      ctx.shadowBlur = on ? 6 * SCALE : 0;
      const eased = 1 - Math.pow(1 - set.draw, 3);
      for (const { path, length } of set.paths) {
        ctx.setLineDash(eased < 1 ? [length * eased, length] : []);
        ctx.stroke(path);
      }
    }
    ctx.restore();
  }

  dispose() {
    this.texture.dispose();
  }
}
