import test from "node:test";
import assert from "node:assert/strict";
import { currentWoAVotingWeekStart } from "../dist/services/communityProgressService.js";
import { WOA_VOTE_XP } from "../dist/services/woaVotingService.js";

test("voter week starts Monday at midnight in the rankings timezone", () => {
  const beforeMonday = new Date("2026-12-30T12:00:00.000Z");
  assert.equal(currentWoAVotingWeekStart(beforeMonday).toISOString(), "2026-12-27T23:00:00.000Z");
});

test("voter week follows Paris daylight-saving time", () => {
  const afterMonday = new Date("2027-03-29T01:00:00.000Z");
  assert.equal(currentWoAVotingWeekStart(afterMonday).toISOString(), "2027-03-28T22:00:00.000Z");
});

test("the configured verified-vote XP award is explicit", () => {
  assert.equal(WOA_VOTE_XP, 10);
});
