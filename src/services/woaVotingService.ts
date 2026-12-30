import { prisma } from "../database/prisma.js";
import { currentWoAVotingWeekStart } from "./communityProgressService.js";

export const WOA_VOTE_XP = 10;

export async function recordArkasaVote(input: {
  guildId: string;
  voteId: string;
  discordUserId: string | null;
  votedAt: Date;
  verified?: boolean;
}) {
  try {
    await prisma.$transaction(async tx => {
      await tx.woAVote.create({
        data: {
          externalVoteId: input.voteId,
          guildId: input.guildId,
          discordUserId: input.discordUserId,
          votedAt: input.votedAt,
          verified: input.verified !== false
        }
      });

      if (!input.discordUserId || input.verified === false) return;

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
    return { recorded: true, xpAwarded: Boolean(input.discordUserId) && input.verified !== false ? WOA_VOTE_XP : 0 };
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      // Only the unique provider vote ID proves this is a harmless webhook retry.
      // Any other uniqueness conflict must surface so we never hide an integrity error.
      const existingVote = await prisma.woAVote.findUnique({
        where: { externalVoteId: input.voteId },
        select: { id: true }
      });
      if (existingVote) return { recorded: false, xpAwarded: 0 };
    }
    throw error;
  }
}

export async function getWoAVoteSummary(guildId: string, userId: string) {
  const [lifetime, weekly] = await Promise.all([
    prisma.woAVote.count({ where: { guildId, discordUserId: userId, verified: true } }),
    prisma.woAVote.count({ where: { guildId, discordUserId: userId, verified: true, votedAt: { gte: currentWoAVotingWeekStart() } } })
  ]);
  return { lifetime, weekly };
}
