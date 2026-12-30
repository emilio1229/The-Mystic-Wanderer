import test from "node:test";
import assert from "node:assert/strict";
import { currentWoAVotingWeekStart } from "../dist/services/communityProgressService.js";
import { WOA_VOTE_XP } from "../dist/services/woaVotingService.js";

test("voting totals use the same Monday 00:00 UTC week as Community XP", () => {
  const duringWeek = new Date("2026-12-30T12:00:00.000Z");
  assert.equal(currentWoAVotingWeekStart(duringWeek).toISOString(), "2026-12-28T00:00:00.000Z");
});

test("the UTC week boundary is stable across daylight-saving changes elsewhere", () => {
  const duringSummer = new Date("2027-07-12T01:00:00.000Z");
  assert.equal(currentWoAVotingWeekStart(duringSummer).toISOString(), "2027-07-12T00:00:00.000Z");
});

test("the configured verified-vote XP award is explicit", () => {
  assert.equal(WOA_VOTE_XP, 10);
});
