import test, { after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import "dotenv/config";

const databaseEnabled = Boolean(process.env.DATABASE_URL);
const { prisma } = await import("../dist/database/prisma.js");
const { recordArkasaVote, setTopGamesUsername, createPendingTopGamesVote, markTopGamesVoteClaimed, getWoAVoteSummary } = await import("../dist/services/woaVotingService.js");

after(async () => {
  await prisma.$disconnect();
});

test("a verified vote awards exactly 10 XP once, including webhook retries", { skip: !databaseEnabled }, async () => {
  const guildId = "test-guild-" + randomUUID();
  const discordUserId = "test-user-" + randomUUID();
  const voteId = "test-vote-" + randomUUID();
  const votedAt = new Date();

  try {
    const first = await recordArkasaVote({ guildId, voteId, discordUserId, votedAt });
    const retry = await recordArkasaVote({ guildId, voteId, discordUserId, votedAt });

    assert.deepEqual(first, { recorded: true, xpAwarded: 10 });
    assert.deepEqual(retry, { recorded: false, xpAwarded: 0 });

    const [votes, xpTransactions, profile] = await Promise.all([
      prisma.woAVote.count({ where: { guildId, externalVoteId: voteId } }),
      prisma.woACommunityXpTransaction.findMany({ where: { guildId, userId: discordUserId, source: "vote" } }),
      prisma.woACommunityProfile.findUnique({ where: { guildId_userId: { guildId, userId: discordUserId } } })
    ]);

    assert.equal(votes, 1);
    assert.equal(xpTransactions.length, 1);
    assert.equal(xpTransactions[0].amount, 10);
    assert.equal(profile?.totalXp, BigInt(10));
  } finally {
    await prisma.$transaction([
      prisma.woAVote.deleteMany({ where: { guildId } }),
      prisma.woACommunityXpTransaction.deleteMany({ where: { guildId } }),
      prisma.woACommunityProfile.deleteMany({ where: { guildId } })
    ]);
  }
});

test("an unlinked but signed vote is recorded without awarding XP", { skip: !databaseEnabled }, async () => {
  const guildId = "test-guild-" + randomUUID();
  const voteId = "test-vote-" + randomUUID();

  try {
    const result = await recordArkasaVote({ guildId, voteId, discordUserId: null, votedAt: new Date() });
    const [vote, xpCount] = await Promise.all([
      prisma.woAVote.findUnique({ where: { externalVoteId: voteId } }),
      prisma.woACommunityXpTransaction.count({ where: { guildId } })
    ]);

    assert.deepEqual(result, { recorded: true, xpAwarded: 0 });
    assert.equal(vote?.discordUserId, null);
    assert.equal(vote?.verified, true);
    assert.equal(xpCount, 0);
  } finally {
    await prisma.$transaction([
      prisma.woAVote.deleteMany({ where: { guildId } }),
      prisma.woACommunityXpTransaction.deleteMany({ where: { guildId } })
    ]);
  }
});

test("an explicitly unverified provider vote is recorded but never awards XP", { skip: !databaseEnabled }, async () => {
  const guildId = "test-guild-" + randomUUID();
  const discordUserId = "test-user-" + randomUUID();
  const voteId = "test-vote-" + randomUUID();

  try {
    const result = await recordArkasaVote({ guildId, voteId, discordUserId, votedAt: new Date(), verified: false });
    const [vote, xpCount, profile] = await Promise.all([
      prisma.woAVote.findUnique({ where: { externalVoteId: voteId } }),
      prisma.woACommunityXpTransaction.count({ where: { guildId } }),
      prisma.woACommunityProfile.findUnique({ where: { guildId_userId: { guildId, userId: discordUserId } } })
    ]);

    assert.deepEqual(result, { recorded: true, xpAwarded: 0 });
    assert.equal(vote?.verified, false);
    assert.equal(xpCount, 0);
    assert.equal(profile, null);
  } finally {
    await prisma.woAVote.deleteMany({ where: { guildId } });
  }
});

test("a ledger uniqueness conflict rolls back the vote instead of being mistaken for a duplicate", { skip: !databaseEnabled }, async () => {
  const guildId = "test-guild-" + randomUUID();
  const discordUserId = "test-user-" + randomUUID();
  const voteId = "test-vote-" + randomUUID();
  const sourceKey = "vote:arkasa:" + voteId;

  try {
    await prisma.woACommunityXpTransaction.create({
      data: {
        id: "fixture-" + randomUUID(),
        sourceKey,
        guildId,
        userId: discordUserId,
        amount: 1,
        source: "test",
        details: "intentional uniqueness conflict"
      }
    });

    await assert.rejects(recordArkasaVote({ guildId, voteId, discordUserId, votedAt: new Date() }));
    const vote = await prisma.woAVote.findUnique({ where: { externalVoteId: voteId } });
    assert.equal(vote, null);
  } finally {
    await prisma.$transaction([
      prisma.woAVote.deleteMany({ where: { guildId } }),
      prisma.woACommunityXpTransaction.deleteMany({ where: { guildId } }),
      prisma.woACommunityProfile.deleteMany({ where: { guildId } })
    ]);
  }
});

test("a confirmed Top Games claim is counted separately and never awards XP", { skip: !databaseEnabled }, async () => {
  const guildId = "test-guild-" + randomUUID();
  const discordUserId = "test-user-" + randomUUID();
  const username = "topgames-" + randomUUID().slice(0, 8);

  try {
    await setTopGamesUsername(guildId, discordUserId, username);
    const pending = await createPendingTopGamesVote(guildId, discordUserId, username);
    const beforeClaim = await getWoAVoteSummary(guildId, discordUserId);
    assert.equal(beforeClaim.topGamesLifetime, 0);
    assert.equal(beforeClaim.arkasaLifetime, 0);

    await markTopGamesVoteClaimed(pending.externalVoteId);
    const [summary, xpCount, storedVote] = await Promise.all([
      getWoAVoteSummary(guildId, discordUserId),
      prisma.woACommunityXpTransaction.count({ where: { guildId, userId: discordUserId } }),
      prisma.woAVote.findUnique({ where: { externalVoteId: pending.externalVoteId } })
    ]);

    assert.equal(summary.topGamesLifetime, 1);
    assert.equal(summary.arkasaLifetime, 0);
    assert.equal(summary.topGamesUsername, username);
    assert.ok(summary.topGamesNextAt instanceof Date);
    assert.equal(xpCount, 0);
    assert.equal(storedVote?.provider, "topgames");
    assert.equal(storedVote?.verified, false);
    assert.ok(storedVote?.providerClaimedAt instanceof Date);
  } finally {
    await prisma.$transaction([
      prisma.woAVote.deleteMany({ where: { guildId } }),
      prisma.woACommunityXpTransaction.deleteMany({ where: { guildId } }),
      prisma.woACommunityProfile.deleteMany({ where: { guildId } })
    ]);
  }
});
