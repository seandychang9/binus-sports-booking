import { test } from "node:test";
import assert from "node:assert/strict";
import { levelFor, summarise } from "../src/lib/availability";

test("more than half open is high, some open is low, none is none", () => {
  assert.equal(levelFor(7, 13), "high");
  assert.equal(levelFor(6, 12), "low"); // exactly half is not "plenty"
  assert.equal(levelFor(1, 52), "low");
  assert.equal(levelFor(0, 52), "none");
  assert.equal(levelFor(0, 0), "none"); // closed day
});

test("summarise counts slots across courts; conflicts still count as open", () => {
  const slot = (status: "AVAILABLE" | "UNAVAILABLE" | "PAST" | "USER_CONFLICT" | "BOOKED_BY_YOU") => ({ status }) as never;
  const day = summarise("2026-12-11", [
    { slots: [slot("AVAILABLE"), slot("UNAVAILABLE")] },
    { slots: [slot("USER_CONFLICT"), slot("BOOKED_BY_YOU"), slot("PAST")] },
  ]);
  assert.deepEqual(day, { date: "2026-12-11", open: 2, total: 5, level: "low" });
});
