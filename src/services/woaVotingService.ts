import { prisma } from "../database/prisma.js";
import { currentWoAVotingWeekStart } from "./communityProgressService.js";

export const WOA_VOTE_XP = 10;

export async function recordArkasaVote(input: {
  guildId: string;
  voteId: string;
  discordUserId: string | null;
  eosId: string | null;
  playerName: string | null;
  votedAt: Date;
}) {
  try {
    await prisma.$transaction(async tx => {
      await tx.woAVote.create({
        data: {
          externalVoteId: input.voteId,
          guildId: input.guildId,
          discordUserId: input.discordUserId,
          eosId: input.eosId,
          playerName: input.playerName,
          votedAt: input.votedAt,
          verified: true
        }
      });

      if (!input.discordUserId) return;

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
    return { recorded: true, xpAwarded: Boolean(input.discordUserId) ? WOA_VOTE_XP : 0 };
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return { recorded: false, xpAwarded: 0 };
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

export async function getWoAWeeklyVoterLeaderboard(guildId: string, limit = 10) {
  const rows = await prisma.woAVote.groupBy({
    by: ["discordUserId"],
    where: { guildId, discordUserId: { not: null }, verified: true, votedAt: { gte: currentWoAVotingWeekStart() } },
    _count: { _all: true },
    orderBy: { _count: { discordUserId: "desc" } },
    take: Math.max(1, Math.min(10, limit))
  });
  const userIds = rows.map(row => row.discordUserId).filter((id): id is string => Boolean(id));
  if (!userIds.length) return [];
  const members = await prisma.discordMember.findMany({
    where: { guildId, discordUserId: { in: userIds } },
    select: { discordUserId: true, displayName: true, username: true }
  });
  const names = new Map(members.map(member => [member.discordUserId, member.displayName || member.username]));
  return rows.flatMap(row => row.discordUserId ? [{
    userId: row.discordUserId,
    name: names.get(row.discordUserId) ?? "WoA Member",
    votes: row._count._all
  }] : []);
}
