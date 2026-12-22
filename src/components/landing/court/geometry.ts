import type { SportId } from "./sports";

// One source of truth for the hall markings, used by the SVG fallback and the 3D floor texture.
// Plan units: 25 px per metre, 1000 x 550 px = 40 x 22 m, origin top-left.
// World units (3D): metres, origin at hall centre, x along the length, z across.

export const PX_PER_M = 25;
export const PLAN_W = 1000;
export const PLAN_H = 550;

export const toWorldX = (px: number) => (px - PLAN_W / 2) / PX_PER_M;
export const toWorldZ = (py: number) => (py - PLAN_H / 2) / PX_PER_M;

const rect = (x: number, y: number, w: number, h: number) => `M${x} ${y}h${w}v${h}h${-w}Z`;
const circle = (cx: number, cy: number, r: number) =>
  `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
const line = (x1: number, y1: number, x2: number, y2: number) => `M${x1} ${y1}L${x2} ${y2}`;

export const BADMINTON_ROWS = [40, 199, 358];
const BADMINTON_DEPTH = 152.5;

function badmintonCourt(y: number): string[] {
  return [
    rect(332.5, y, 335, BADMINTON_DEPTH),
    line(500, y - 6, 500, y + BADMINTON_DEPTH + 6),
    line(332.5, y + 11.5, 667.5, y + 11.5),
    line(332.5, y + 141, 667.5, y + 141),
    line(450.5, y, 450.5, y + BADMINTON_DEPTH),
    line(549.5, y, 549.5, y + BADMINTON_DEPTH),
    line(351.5, y, 351.5, y + BADMINTON_DEPTH),
    line(648.5, y, 648.5, y + BADMINTON_DEPTH),
    line(332.5, y + 76.25, 450.5, y + 76.25),
    line(549.5, y + 76.25, 667.5, y + 76.25),
  ];
}

export const COURT_LINES: Record<SportId, string[]> = {
  // Futsal 40 x 20 m
  futsal: [
    rect(2, 25, 996, 500),
    line(500, 25, 500, 525),
    circle(500, 275, 75),
    "M2 87.5A150 150 0 0 1 152 237.5L152 312.5A150 150 0 0 1 2 462.5",
    "M998 87.5A150 150 0 0 0 848 237.5L848 312.5A150 150 0 0 0 998 462.5",
  ],
  // Basketball 28 x 15 m
  basketball: [
    rect(150, 87.5, 700, 375),
    line(500, 87.5, 500, 462.5),
    circle(500, 275, 45),
    rect(150, 213.75, 145, 122.5),
    rect(705, 213.75, 145, 122.5),
    circle(295, 275, 45),
    circle(705, 275, 45),
    "M150 110L224.8 110A168.75 168.75 0 0 1 224.8 440L150 440",
    "M850 110L775.2 110A168.75 168.75 0 0 0 775.2 440L850 440",
  ],
  // Volleyball 18 x 9 m, 3 m attack lines
  volleyball: [
    rect(275, 162.5, 450, 225),
    line(500, 150, 500, 400),
    line(425, 162.5, 425, 387.5),
    line(575, 162.5, 575, 387.5),
  ],
  // Badminton 13.4 x 6.1 m, three courts across the hall
  badminton: BADMINTON_ROWS.flatMap(badmintonCourt),
};

// Key positions in world metres.
export const RING = { x: toWorldX(810.6), y: 3.05, z: 0, radius: 0.225 };
export const BACKBOARD_X = toWorldX(850) - 1.2;
export const GOAL = { x: toWorldX(998), halfWidth: 1.5, height: 2, depth: 1 };
export const VOLLEY_NET = { x: 0, top: 2.43, halfWidth: 4.75, band: 1 };
export const BADMINTON_NET = { x: 0, top: 1.55, halfWidth: 3.05, band: 0.76 };
export const BADMINTON_CENTRES_Z = BADMINTON_ROWS.map((y) => toWorldZ(y + BADMINTON_DEPTH / 2));
