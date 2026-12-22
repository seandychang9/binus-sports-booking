import { test } from "node:test";
import assert from "node:assert/strict";
import {
  computePenaltyAfterCancel,
  getSportFormats,
  isWithinLateCancelWindow,
  minutesUntilSessionStart,
  resolveUserPenalty,
  SUSPENSION_DURATION_MS,
  validateParticipantNims,
} from "../src/lib/booking-rules";

test("late-cancel window triggers only at 1 to 30 minutes before session start", () => {
  const now = { date: "2026-12-22", time: "09:30" };
  assert.equal(minutesUntilSessionStart("2026-12-22", "10:01", now), 31);
  assert.equal(isWithinLateCancelWindow("2026-12-22", "10:01", now), false);

  assert.equal(minutesUntilSessionStart("2026-12-22", "10:00", now), 30);
  assert.equal(isWithinLateCancelWindow("2026-12-22", "10:00", now), true);

  assert.equal(minutesUntilSessionStart("2026-12-22", "09:31", now), 1);
  assert.equal(isWithinLateCancelWindow("2026-12-22", "09:31", now), true);

  assert.equal(minutesUntilSessionStart("2026-12-22", "09:30", now), 0);
  assert.equal(isWithinLateCancelWindow("2026-12-22", "09:30", now), false);
});

test("3 late cancellations lock court booking for 7 days, then reset after expiry", () => {
  const baseTime = new Date("2026-12-22T02:30:00.000Z");

  // Early cancellation adds zero strikes.
  const early = computePenaltyAfterCancel(
    { lateCancelStrikes: 0, bookingSuspendedUntil: null },
    false,
    baseTime
  );
  assert.equal(early.nextStrikes, 0);
  assert.equal(early.triggeredSuspension, false);
  assert.equal(early.penalty.isSuspended, false);

  // Strike 1
  const s1 = computePenaltyAfterCancel(
    { lateCancelStrikes: 0, bookingSuspendedUntil: null },
    true,
    baseTime
  );
  assert.equal(s1.nextStrikes, 1);
  assert.equal(s1.penalty.isSuspended, false);

  // Strike 2
  const s2 = computePenaltyAfterCancel(
    { lateCancelStrikes: s1.nextStrikes, bookingSuspendedUntil: s1.nextSuspendedUntil },
    true,
    baseTime
  );
  assert.equal(s2.nextStrikes, 2);
  assert.equal(s2.penalty.isSuspended, false);

  // Strike 3 -> 7-day suspension
  const s3 = computePenaltyAfterCancel(
    { lateCancelStrikes: s2.nextStrikes, bookingSuspendedUntil: s2.nextSuspendedUntil },
    true,
    baseTime
  );
  assert.equal(s3.nextStrikes, 3);
  assert.equal(s3.triggeredSuspension, true);
  assert.equal(s3.penalty.isSuspended, true);
  assert.equal(
    s3.nextSuspendedUntil?.getTime(),
    baseTime.getTime() + SUSPENSION_DURATION_MS
  );

  // 6 days later: still suspended.
  const day6 = new Date(baseTime.getTime() + 6 * 24 * 60 * 60 * 1000);
  assert.equal(
    resolveUserPenalty(
      { lateCancelStrikes: s3.nextStrikes, bookingSuspendedUntil: s3.nextSuspendedUntil },
      day6
    ).isSuspended,
    true
  );

  // After 7 days: suspension expires and strikes reset to 0.
  const day8 = new Date(baseTime.getTime() + 8 * 24 * 60 * 60 * 1000);
  const cleared = resolveUserPenalty(
    { lateCancelStrikes: s3.nextStrikes, bookingSuspendedUntil: s3.nextSuspendedUntil },
    day8
  );
  assert.equal(cleared.isSuspended, false);
  assert.equal(cleared.activeStrikes, 0);
});

test("basketball formats enforce exact on-court players (6 for 3on3, 10 for 5on5) plus up to 2 substitutes", () => {
  const formats = getSportFormats("Basketball");
  const half = formats.find((f) => f.id === "3on3");
  const full = formats.find((f) => f.id === "full_court");
  assert.ok(half);
  assert.ok(full);
  assert.equal(half.requiredPlayers, 6);
  assert.equal(half.maxSubstitutes, 2);
  assert.equal(half.minFriends, 5);
  assert.equal(half.maxFriends, 7);
  assert.equal(half.hintEn, "6 players · up to 2 substitutes");

  assert.equal(full.requiredPlayers, 10);
  assert.equal(full.maxSubstitutes, 2);
  assert.equal(full.minFriends, 9);
  assert.equal(full.maxFriends, 11);
  assert.equal(full.hintEn, "10 players · up to 2 substitutes");

  // Valid 3on3 with 6 total players (host + 5 NIMs)
  const okHalf = validateParticipantNims({
    rawNims: ["2702100002", "2702100003", "2702100004", "2702100005", "2702100006"],
    bookerCampusId: "2702100001",
    format: half,
  });
  assert.equal(okHalf.ok, true);

  // Valid 3on3 with +2 substitutes (host + 7 NIMs = 8 players)
  const okHalfWithSubs = validateParticipantNims({
    rawNims: [
      "2702100002",
      "2702100003",
      "2702100004",
      "2702100005",
      "2702100006",
      "2702100007",
      "2702100008",
    ],
    bookerCampusId: "2702100001",
    format: half,
  });
  assert.equal(okHalfWithSubs.ok, true);

  // Rejects > 2 substitutes
  const tooManySubs = validateParticipantNims({
    rawNims: [
      "2702100002",
      "2702100003",
      "2702100004",
      "2702100005",
      "2702100006",
      "2702100007",
      "2702100008",
      "2702100009",
    ],
    bookerCampusId: "2702100001",
    format: half,
  });
  assert.equal(tooManySubs.ok, false);
  if (!tooManySubs.ok) assert.equal(tooManySubs.code, "COUNT");

  // Full court rejects fewer than 10 total players (needs 9 NIMs)
  const tooFewFull = validateParticipantNims({
    rawNims: ["2702100002", "2702100003", "2702100004", "2702100005", "2702100006"],
    bookerCampusId: "2702100001",
    format: full,
  });
  assert.equal(tooFewFull.ok, false);
  if (!tooFewFull.ok) assert.equal(tooFewFull.code, "COUNT");

  // Rejects booker's own NIM
  const selfNim = validateParticipantNims({
    rawNims: ["2702100001", "2702100003", "2702100004", "2702100005", "2702100006"],
    bookerCampusId: "2702100001",
    format: half,
  });
  assert.equal(selfNim.ok, false);
  if (!selfNim.ok) assert.equal(selfNim.code, "SELF");

  // Rejects duplicate NIMs
  const dupNim = validateParticipantNims({
    rawNims: ["2702100002", "2702100002", "2702100004", "2702100005", "2702100006"],
    bookerCampusId: "2702100001",
    format: half,
  });
  assert.equal(dupNim.ok, false);
  if (!dupNim.ok) assert.equal(dupNim.code, "DUPLICATE");

  // Rejects malformed NIM
  const badFormat = validateParticipantNims({
    rawNims: ["12345", "2702100003", "2702100004", "2702100005", "2702100006"],
    bookerCampusId: "2702100001",
    format: half,
  });
  assert.equal(badFormat.ok, false);
  if (!badFormat.ok) assert.equal(badFormat.code, "FORMAT");
});
