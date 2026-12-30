import { randomUUID } from "node:crypto";
import { prisma } from "../database/prisma.js";
import { currentWoAVotingWeekStart } from "./communityProgressService.js";

export const WOA_VOTE_XP = 10;
export const WOA_VOTE_COOLDOWN_MS = 2 * 60 * 60 * 1000;

export async function recordArkasaVote(input: {
  guildId: string;
  voteId: string;
  discordUserId: string | null;
  eosId?: string | null;
  votedAt: Date;
  verified?: boolean;
  awardXp?: boolean;
  providerClaimed?: boolean;
}) {
  const verified = input.verified !== false;
  const awardXp = verified && input.awardXp !== false && Boolean(input.discordUserId);
  try {
    await prisma.$transaction(async tx => {
      await tx.woAVote.create({
        data: {
          externalVoteId: input.voteId,
          provider: "arkasa",
          guildId: input.guildId,
          discordUserId: input.discordUserId,
          eosId: input.eosId ?? null,
          votedAt: input.votedAt,
          verified,
          providerClaimedAt: input.providerClaimed ? new Date() : null
        }
      });

      if (!awardXp || !input.discordUserId) return;

      const sourceKey = "vote:arkasa:" + input.voteId;
      await tx.woACommunityXpTransaction.create({
        data: {
          id: sourceKey,
          sourceKey,
          guildId: input.guildId,
          userId: input.discordUserId,
          amount: WOA_VOTE_XP,
          source: "vote",
          details: "Verified ARK ASA server vote",
          createdAt: input.votedAt
        }
      });
      await tx.woACommunityProfile.upsert({
        where: { guildId_userId: { guildId: input.guildId, userId: input.discordUserId } },
        create: { guildId: input.guildId, userId: input.discordUserId, totalXp: BigInt(WOA_VOTE_XP) },
        update: { totalXp: { increment: BigInt(WOA_VOTE_XP) } }
      });
    });
    return { recorded: true, xpAwarded: awardXp ? WOA_VOTE_XP : 0 };
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      const existingVote = await prisma.woAVote.findUnique({
        where: { externalVoteId: input.voteId },
        select: { id: true }
      });
      if (existingVote) return { recorded: false, xpAwarded: 0 };
    }
    throw error;
  }
}

export async function getPendingArkasaVoteClaims(guildId: string, now = new Date()) {
  const validSince = new Date(now.getTime() - WOA_VOTE_COOLDOWN_MS);
  return prisma.woAVote.findMany({
    where: {
      guildId,
      provider: "arkasa",
      verified: true,
      discordUserId: { not: null },
      providerClaimedAt: null,
      votedAt: { gte: validSince }
    },
    orderBy: { votedAt: "asc" },
    take: 100
  });
}

export async function markArkasaVoteClaimed(voteId: string, claimedAt = new Date()) {
  await prisma.woAVote.updateMany({
    where: { externalVoteId: voteId, provider: "arkasa", providerClaimedAt: null },
    data: { providerClaimedAt: claimedAt }
  });
}

export async function setTopGamesUsername(guildId: string, userId: string, username: string) {
  const normalized = username.trim();
  return prisma.woACommunityProfile.upsert({
    where: { guildId_userId: { guildId, userId } },
    create: { guildId, userId, topGamesUsername: normalized },
    update: { topGamesUsername: normalized }
  });
}

export async function getTopGamesUsername(guildId: string, userId: string) {
  const profile = await prisma.woACommunityProfile.findUnique({
    where: { guildId_userId: { guildId, userId } },
    select: { topGamesUsername: true }
  });
  return profile?.topGamesUsername ?? null;
}

export async function getPendingTopGamesVote(guildId: string, userId: string, username: string) {
  return prisma.woAVote.findFirst({
    where: {
      guildId,
      discordUserId: userId,
      provider: "topgames",
      providerUsername: username,
      providerClaimedAt: null
    },
    orderBy: { createdAt: "desc" }
  });
}

export async function createPendingTopGamesVote(guildId: string, userId: string, username: string, votedAt = new Date()) {
  return prisma.woAVote.create({
    data: {
      externalVoteId: "topgames:" + randomUUID(),
      provider: "topgames",
      providerUsername: username,
      guildId,
      discordUserId: userId,
      votedAt,
      verified: false
    }
  });
}

export async function markTopGamesVoteClaimed(voteId: string, claimedAt = new Date()) {
  await prisma.woAVote.updateMany({
    where: { externalVoteId: voteId, provider: "topgames", providerClaimedAt: null },
    data: { providerClaimedAt: claimedAt }
  });
}

export async function getWoAVoteSummary(guildId: string, userId: string) {
  const weekStart = currentWoAVotingWeekStart();
  const [arkasaLifetime, arkasaWeekly, arkasaLatest, topGamesLifetime, topGamesLatest, profile] = await Promise.all([
    prisma.woAVote.count({ where: { guildId, discordUserId: userId, provider: "arkasa", verified: true } }),
    prisma.woAVote.count({ where: { guildId, discordUserId: userId, provider: "arkasa", verified: true, votedAt: { gte: weekStart } } }),
    prisma.woAVote.findFirst({ where: { guildId, discordUserId: userId, provider: "arkasa", verified: true }, orderBy: { votedAt: "desc" }, select: { votedAt: true } }),
    prisma.woAVote.count({ where: { guildId, discordUserId: userId, provider: "topgames", providerClaimedAt: { not: null } } }),
    prisma.woAVote.findFirst({ where: { guildId, discordUserId: userId, provider: "topgames", providerClaimedAt: { not: null } }, orderBy: { votedAt: "desc" }, select: { votedAt: true } }),
    prisma.woACommunityProfile.findUnique({ where: { guildId_userId: { guildId, userId } }, select: { topGamesUsername: true } })
  ]);
  const nextVoteAt = (date?: Date | null) => date ? new Date(date.getTime() + WOA_VOTE_COOLDOWN_MS) : null;
  const arkasaNextAt = nextVoteAt(arkasaLatest?.votedAt);
  const topGamesNextAt = nextVoteAt(topGamesLatest?.votedAt);
  return {
    lifetime: arkasaLifetime,
    weekly: arkasaWeekly,
    arkasaNextAt: arkasaNextAt && arkasaNextAt.getTime() > Date.now() ? arkasaNextAt : null,
    topGamesLifetime,
    topGamesNextAt: topGamesNextAt && topGamesNextAt.getTime() > Date.now() ? topGamesNextAt : null,
    topGamesUsername: profile?.topGamesUsername ?? null
  };
}
