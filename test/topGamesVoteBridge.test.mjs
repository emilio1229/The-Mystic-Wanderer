import test, { after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import "dotenv/config";

process.env.TOP_GAMES_API_KEY = "test-top-games-server-token";
const databaseEnabled = Boolean(process.env.DATABASE_URL);
const originalFetch = globalThis.fetch;
const { prisma } = await import("../dist/database/prisma.js");
const { getTopGamesVoteStatus, recordVerifiedTopGamesVote } = await import("../dist/services/topGamesVoteBridge.js");

after(async () => {
  globalThis.fetch = originalFetch;
  await prisma.$disconnect();
});

test("Top Games username status accepts the three provider response codes", async () => {
  const requested = [];
  globalThis.fetch = async (input, init) => {
    requested.push({ url: String(input), init });
    const code = requested.length - 1;
    return new Response(String(code), { status: 200 });
  };

  assert.equal(await getTopGamesVoteStatus("WoAPlayer"), 0);
  assert.equal(await getTopGamesVoteStatus("WoAPlayer"), 1);
  assert.equal(await getTopGamesVoteStatus("WoAPlayer"), 2);

  assert.equal(requested.length, 3);
  for (const request of requested) {
    const url = new URL(request.url);
    assert.equal(url.origin, "https://api.top-games.net");
    assert.equal(url.pathname, "/v1/votes/check");
    assert.equal(url.searchParams.get("server_token"), "test-top-games-server-token");
    assert.equal(url.searchParams.get("playername"), "WoAPlayer");
    assert.equal(request.init.redirect, "error");
  }
});

test("Top Games status rejects invalid usernames before making a request", async () => {
  let called = false;
  globalThis.fetch = async () => {
    called = true;
    return new Response("1", { status: 200 });
  };

  await assert.rejects(getTopGamesVoteStatus(" "), /username is not valid/i);
  assert.equal(called, false);
});

test("Top Games status rejects unknown provider responses", async () => {
  globalThis.fetch = async () => new Response("unexpected", { status: 200 });
  await assert.rejects(getTopGamesVoteStatus("WoAPlayer"), /unrecognized vote response/i);
});

test("a Top Games vote is recorded once only after the provider claim succeeds", { skip: !databaseEnabled }, async () => {
  const guildId = "test-guild-" + randomUUID();
  const userId = "test-user-" + randomUUID();
  const username = "topgames-" + randomUUID().slice(0, 8);
  const requests = [];
  globalThis.fetch = async input => {
    requests.push(new URL(String(input)).pathname);
    return new Response("1", { status: 200 });
  };

  try {
    const first = await recordVerifiedTopGamesVote(guildId, userId, username);
    const [vote, count] = await Promise.all([
      prisma.woAVote.findFirst({ where: { guildId, discordUserId: userId, provider: "topgames" } }),
      prisma.woAVote.count({ where: { guildId, discordUserId: userId, provider: "topgames", providerClaimedAt: { not: null } } })
    ]);
    const retry = await recordVerifiedTopGamesVote(guildId, userId, username);

    assert.deepEqual(first, { recorded: true, reason: "recorded" });
    assert.deepEqual(retry, { recorded: false, reason: "user_cooldown" });
    assert.deepEqual(requests, ["/v1/votes/check", "/v1/votes/claim-username"]);
    assert.equal(count, 1);
    assert.equal(vote?.verified, true);
    assert.ok(vote?.providerClaimedAt instanceof Date);
  } finally {
    await prisma.woAVote.deleteMany({ where: { guildId } });
  }
});

test("a rejected Top Games claim is not counted and its pending row is removed", { skip: !databaseEnabled }, async () => {
  const guildId = "test-guild-" + randomUUID();
  const userId = "test-user-" + randomUUID();
  const username = "topgames-" + randomUUID().slice(0, 8);
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    return new Response(calls === 1 ? "1" : "0", { status: 200 });
  };

  try {
    const result = await recordVerifiedTopGamesVote(guildId, userId, username);
    const pendingCount = await prisma.woAVote.count({ where: { guildId, discordUserId: userId, provider: "topgames" } });

    assert.deepEqual(result, { recorded: false, reason: "claim_failed" });
    assert.equal(pendingCount, 0);
  } finally {
    await prisma.woAVote.deleteMany({ where: { guildId } });
  }
});
