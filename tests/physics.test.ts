import { test } from "node:test";
import assert from "node:assert/strict";
import { createSim, SIM_DT, stepSim, SHUTTLE_TARGET_X, type Sim } from "../src/components/landing/court/physics";
import { BACKBOARD_X, BADMINTON_NET, GOAL, RING, VOLLEY_NET } from "../src/components/landing/court/geometry";

const DT = SIM_DT;

// Run until rest (or timeout), calling `watch` with the state before and after each step.
function run(sim: Sim, watch?: (before: Sim, after: Sim) => void, maxT = 12) {
  while (!sim.resting && sim.t < maxT) {
    const before = { ...sim, p: { ...sim.p }, v: { ...sim.v } };
    stepSim(sim, DT);
    watch?.(before, sim);
  }
  return sim;
}

test("basketball drops through the ring, then comes to rest on the floor", () => {
  const sim = createSim("basketball");
  let crossing = null as { dist: number } | null;
  let throughBoard = false;
  let firstFloor = null as { x: number; z: number } | null;
  run(sim, (before, after) => {
    if (!firstFloor && after.p.y <= after.radius + 1e-3) firstFloor = { x: after.p.x, z: after.p.z };
    // Under the board is open floor; only the board itself (2.9-4.0 m high, 1.8 m wide) blocks.
    const atBoard = after.p.y > 2.9 && after.p.y < 4.0 && Math.abs(after.p.z) < 0.9;
    if (atBoard && after.p.x + after.radius > BACKBOARD_X + 1e-6) throughBoard = true;
    if (!crossing && before.p.y >= RING.y && after.p.y < RING.y) {
      crossing = { dist: Math.hypot(after.p.x - RING.x, after.p.z - RING.z) };
    }
  });
  assert.ok(crossing, "ball never came down through the ring height");
  // Clean through: centre within ring radius minus ball radius.
  assert.ok(crossing!.dist < RING.radius - sim.radius, `missed by ${crossing!.dist.toFixed(3)} m`);
  assert.ok(!throughBoard, "went through the backboard");
  // A swish drops almost straight down: the first bounce is right under the hoop, not metres past it.
  assert.ok(firstFloor, "never reached the floor");
  assert.ok(Math.hypot(firstFloor!.x - RING.x, firstFloor!.z - RING.z) < 0.6, `first bounce ${firstFloor!.x.toFixed(2)}, ring ${RING.x.toFixed(2)}`);
  assert.ok(sim.resting, "never came to rest");
  assert.ok(Math.abs(sim.p.y - sim.radius) < 1e-3);
});

test("futsal kick ends inside the goal", () => {
  const sim = run(createSim("futsal"));
  assert.ok(sim.p.x > GOAL.x, `stopped at x=${sim.p.x.toFixed(2)}, goal line ${GOAL.x}`);
  assert.ok(sim.p.x <= GOAL.x + GOAL.depth);
  assert.ok(Math.abs(sim.p.z) < GOAL.halfWidth);
});

test("volleyball serve clears the net and lands on the far side", () => {
  const sim = createSim("volleyball");
  let heightAtNet = -1;
  run(sim, (before, after) => {
    if (before.p.x < VOLLEY_NET.x && after.p.x >= VOLLEY_NET.x) heightAtNet = after.p.y;
  });
  assert.ok(heightAtNet > VOLLEY_NET.top + sim.radius, `net crossing at ${heightAtNet.toFixed(2)} m`);
  assert.ok(sim.p.x > 0 && sim.p.x < 20, `should rest in the far half, got x=${sim.p.x.toFixed(2)}`);
});

test("shuttle clears the badminton net and lands near its target", () => {
  const sim = createSim("badminton");
  let heightAtNet = -1;
  run(sim, (before, after) => {
    if (before.p.x < BADMINTON_NET.x && after.p.x >= BADMINTON_NET.x) heightAtNet = after.p.y;
  });
  assert.ok(heightAtNet > BADMINTON_NET.top + 0.1, `net crossing at ${heightAtNet.toFixed(2)} m`);
  assert.ok(sim.landed);
  assert.ok(Math.abs(sim.p.x - SHUTTLE_TARGET_X) < 0.1, `landed at x=${sim.p.x.toFixed(2)}`);
});
