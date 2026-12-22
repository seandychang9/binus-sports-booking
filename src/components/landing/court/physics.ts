// Small hand-rolled physics for the hero balls: gravity, quadratic air drag, floor bounces
// with friction, rolling, and a few sport-specific colliders (ring + net, backboard, goal net).
// No three.js imports, so it runs in unit tests. Units: metres, seconds.

import { BACKBOARD_X, BADMINTON_NET, GOAL, RING, VOLLEY_NET } from "./geometry";
import type { SportId } from "./sports";

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export const G = 9.81;
/** Fixed simulation step. The scene, the aim solver and the tests all use it, so they agree. */
export const SIM_DT = 1 / 120;

export interface Sim {
  sport: SportId;
  radius: number;
  p: Vec3;
  v: Vec3;
  /** Angular velocity (rad/s), world axes. */
  w: Vec3;
  t: number;
  /** 0..1, how hard the ball is pulling its net right now; drives the net mesh. */
  netPull: number;
  /** Shuttle only: has touched down and stopped. */
  landed: boolean;
  resting: boolean;
}

interface Profile {
  radius: number;
  restitution: number;
  /** Fraction of horizontal speed lost per bounce. */
  bounceFriction: number;
  /** Rolling deceleration on the floor, m/s². */
  rollDecel: number;
  /** Quadratic drag coefficient k in a = -k |v| v. */
  drag: number;
}

const PROFILES: Record<SportId, Profile> = {
  basketball: { radius: 0.12, restitution: 0.74, bounceFriction: 0.12, rollDecel: 0.5, drag: 0.012 },
  futsal: { radius: 0.1, restitution: 0.45, bounceFriction: 0.2, rollDecel: 0.9, drag: 0.01 },
  volleyball: { radius: 0.105, restitution: 0.55, bounceFriction: 0.3, rollDecel: 1.4, drag: 0.02 },
  // Shuttle: terminal velocity ~6.8 m/s, so k = g / vt².
  badminton: { radius: 0.03, restitution: 0, bounceFriction: 1, rollDecel: 0, drag: G / (6.8 * 6.8) },
};

const add = (a: Vec3, b: Vec3, s = 1): Vec3 => ({ x: a.x + b.x * s, y: a.y + b.y * s, z: a.z + b.z * s });
const len = (a: Vec3) => Math.hypot(a.x, a.y, a.z);

/** Initial velocity that carries a drag-free body from `from` to `to` in `t` seconds. */
export function launchVelocity(from: Vec3, to: Vec3, t: number): Vec3 {
  return {
    x: (to.x - from.x) / t,
    y: (to.y - from.y + 0.5 * G * t * t) / t,
    z: (to.z - from.z) / t,
  };
}

/**
 * Launch velocity that hits `to` after `t` seconds with drag included: start from the
 * drag-free answer, fly it, and correct by the miss a few times (shooting method).
 */
export function aimWithDrag(sport: SportId, from: Vec3, to: Vec3, t: number): Vec3 {
  const k = PROFILES[sport].drag;
  let v = launchVelocity(from, to, t);
  for (let i = 0; i < 12; i++) {
    let p = { ...from };
    let u = { ...v };
    for (let elapsed = 0; elapsed < t - 1e-9; elapsed += SIM_DT) {
      const speed = len(u);
      u = add(u, { x: -k * speed * u.x, y: -G - k * speed * u.y, z: -k * speed * u.z }, SIM_DT);
      p = add(p, u, SIM_DT);
    }
    v = add(v, { x: to.x - p.x, y: to.y - p.y, z: to.z - p.z }, 1 / t);
  }
  return v;
}

// Where each throw starts and what it aims for. Starts sit outside the camera frame,
// so the ball arrives already moving instead of popping into view.
export const BASKET_START: Vec3 = { x: RING.x - 6.6, y: 2.15, z: 2.6 };
export const FUTSAL_START: Vec3 = { x: GOAL.x - 9.5, y: 0.1, z: 4.2 };
export const VOLLEY_START: Vec3 = { x: -9.6, y: 2.9, z: 2.4 };
export const SHUTTLE_START: Vec3 = { x: -6.2, y: 2.3, z: 1.1 };
export const SHUTTLE_TARGET_X = 3.9;

function shuttleLaunch(): Vec3 {
  // Fixed 38° elevation toward the far court; bisect speed so the drag-heavy flight
  // lands on SHUTTLE_TARGET_X. (Drag makes the closed-form launch useless here.)
  const dirX = SHUTTLE_TARGET_X - SHUTTLE_START.x;
  const dirZ = -0.6 - SHUTTLE_START.z;
  const flat = Math.hypot(dirX, dirZ);
  const elev = (38 * Math.PI) / 180;
  const velocityFor = (speed: number): Vec3 => ({
    x: (dirX / flat) * speed * Math.cos(elev),
    y: speed * Math.sin(elev),
    z: (dirZ / flat) * speed * Math.cos(elev),
  });
  let lo = 4;
  let hi = 60;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    const sim = createSim("badminton", velocityFor(mid));
    while (!sim.landed && sim.t < 6) stepSim(sim, SIM_DT);
    if (sim.p.x < SHUTTLE_TARGET_X) lo = mid;
    else hi = mid;
  }
  return velocityFor((lo + hi) / 2);
}

export function createSim(sport: SportId, launch?: Vec3): Sim {
  const { radius } = PROFILES[sport];
  const base = { sport, radius, w: { x: 0, y: 0, z: 0 }, t: 0, netPull: 0, landed: false, resting: false };
  switch (sport) {
    case "basketball": {
      // Aim a hair above the ring centre so the ball is still dropping when it gets there.
      const v = launch ?? aimWithDrag(sport, BASKET_START, { x: RING.x, y: RING.y + 0.02, z: RING.z }, 1.35);
      return { ...base, p: { ...BASKET_START }, v, w: { x: 0, y: 0, z: -9 } }; // backspin
    }
    case "futsal": {
      const v = launch ?? aimWithDrag(sport, FUTSAL_START, { x: GOAL.x + 0.45, y: 0.55, z: 0.35 }, 0.95);
      return { ...base, p: { ...FUTSAL_START }, v };
    }
    case "volleyball": {
      const v = launch ?? aimWithDrag(sport, VOLLEY_START, { x: 3.4, y: radius, z: -1.1 }, 1.65);
      return { ...base, p: { ...VOLLEY_START }, v, w: { x: 0, y: 0, z: -12 } }; // topspin
    }
    case "badminton":
      return { ...base, p: { ...SHUTTLE_START }, v: launch ?? shuttleLaunch() };
  }
}

function basketballColliders(s: Sim, dt: number) {
  const dx = s.p.x - RING.x;
  const dz = s.p.z - RING.z;
  const fromCentre = Math.hypot(dx, dz);
  // Inside the net: it funnels the ball to the middle and soaks up speed.
  if (s.p.y < RING.y && s.p.y > RING.y - 0.45 && fromCentre < RING.radius + 0.05) {
    // A real net soaks up sideways speed in the ~0.1 s the ball is inside it, so a swish
    // drops almost straight down instead of carrying on past the hoop.
    const pull = Math.min(1, 10 * dt);
    s.p.x -= dx * pull;
    s.p.z -= dz * pull;
    s.v.x *= Math.exp(-22 * dt);
    s.v.z *= Math.exp(-22 * dt);
    s.v.y = Math.max(s.v.y, -3.4);
    s.netPull = Math.min(1, s.netPull + 6 * dt);
  }
  // Backboard: flat plane facing the court.
  if (s.p.x + s.radius > BACKBOARD_X && s.p.y > 2.9 && s.p.y < 4.0 && Math.abs(s.p.z) < 0.9) {
    s.p.x = BACKBOARD_X - s.radius;
    s.v.x = -Math.abs(s.v.x) * 0.55;
  }
}

function futsalColliders(s: Sim, dt: number) {
  const inMouth = Math.abs(s.p.z) < GOAL.halfWidth - s.radius && s.p.y < GOAL.height - s.radius;
  if (s.p.x > GOAL.x && inMouth) {
    s.v.x *= Math.exp(-4 * dt);
    s.v.z *= Math.exp(-3 * dt);
    const back = GOAL.x + GOAL.depth - s.radius;
    const depth = (s.p.x - GOAL.x) / GOAL.depth;
    s.netPull = Math.max(s.netPull, Math.min(1, depth * 1.2));
    if (s.p.x > back) {
      s.p.x = back;
      s.v.x = -Math.abs(s.v.x) * 0.15;
    }
  }
}

function stepFloor(s: Sim, profile: Profile, dt: number) {
  if (s.p.y > s.radius) return;
  s.p.y = s.radius;
  if (s.v.y < -0.6) {
    s.v.y = -s.v.y * profile.restitution;
    s.v.x *= 1 - profile.bounceFriction;
    s.v.z *= 1 - profile.bounceFriction;
  } else {
    s.v.y = 0;
    const speed = Math.hypot(s.v.x, s.v.z);
    const next = Math.max(0, speed - profile.rollDecel * dt);
    const k = speed > 0 ? next / speed : 0;
    s.v.x *= k;
    s.v.z *= k;
  }
  // Rolling without slipping: spin axis = up × velocity.
  s.w = { x: s.v.z / s.radius, y: 0, z: -s.v.x / s.radius };
}

export function stepSim(s: Sim, dt: number): void {
  if (s.resting) return;
  const profile = PROFILES[s.sport];
  s.t += dt;

  if (s.sport === "badminton" && s.landed) return;

  const speed = len(s.v);
  const a: Vec3 = {
    x: -profile.drag * speed * s.v.x,
    y: -G - profile.drag * speed * s.v.y,
    z: -profile.drag * speed * s.v.z,
  };
  s.v = add(s.v, a, dt);
  s.p = add(s.p, s.v, dt);
  s.netPull = Math.max(0, s.netPull - 1.6 * dt);

  if (s.sport === "basketball") basketballColliders(s, dt);
  if (s.sport === "futsal") futsalColliders(s, dt);

  if (s.sport === "badminton") {
    if (s.p.y <= s.radius) {
      s.p.y = s.radius;
      s.landed = true;
      s.resting = true;
    }
    return;
  }

  stepFloor(s, profile, dt);
  if (s.p.y <= s.radius + 1e-4 && Math.hypot(s.v.x, s.v.z) < 0.02 && Math.abs(s.v.y) < 0.01) {
    s.resting = true;
    s.w = { x: 0, y: 0, z: 0 };
  }
}

export { BADMINTON_NET, VOLLEY_NET };
