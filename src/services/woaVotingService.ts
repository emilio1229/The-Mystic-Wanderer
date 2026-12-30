import { prisma } from "../database/prisma.js";
import { currentWoAVotingWeekStart } from "./communityProgressService.js";

export const WOA_VOTE_XP = 10;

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
  const validSince = new Date(now.getTime() - 2 * 60 * 60 * 1000);
  return prisma.woAVote.findMany({
    where: {
      guildId,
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
    where: { externalVoteId: voteId, providerClaimedAt: null },
    data: { providerClaimedAt: claimedAt }
  });
}

export async function getWoAVoteSummary(guildId: string, userId: string) {
  const [lifetime, weekly] = await Promise.all([
    prisma.woAVote.count({ where: { guildId, discordUserId: userId, verified: true } }),
    prisma.woAVote.count({ where: { guildId, discordUserId: userId, verified: true, votedAt: { gte: currentWoAVotingWeekStart() } } })
  ]);
  return { lifetime, weekly };
}
