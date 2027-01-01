import { randomUUID } from "node:crypto";
import { env } from "../config/env.js";
import { prisma } from "../database/prisma.js";
import { SingleFlight } from "../utils/singleFlight.js";

const TOP_GAMES_API = "https://api.top-games.net/v1/votes/";
const topGamesVoteFlights = new SingleFlight();

function isValidTopGamesUsername(value: string) {
  return value.length >= 2 && value.length <= 64 &&
    value.trim().length >= 2 && !Array.from(value).some(character => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127);
}

async function requestTopGamesCode(endpoint: "check" | "claim-username", username: string) {
  if (!env.topGamesApiKey) throw new Error("Top Games API key is not configured.");
  if (!isValidTopGamesUsername(username)) throw new Error("The Top Games player username is not valid.");

  const query = new URLSearchParams({
    server_token: env.topGamesApiKey,
    playername: username
  });
  const response = await fetch(TOP_GAMES_API + endpoint + "?" + query.toString(), {
    signal: AbortSignal.timeout(8000),
    redirect: "error",
    headers: { Accept: "text/plain, application/json" }
  });
  const body = (await response.text()).trim();

  if (response.status === 401 || response.status === 403 || response.status >= 500) {
    throw new Error("Top Games vote API is temporarily unavailable.");
  }
  if (!response.ok) throw new Error("Top Games rejected the vote verification request.");

  // Top Games username API: 0 = no unclaimed vote, 1 = unclaimed vote, 2 = already claimed.
  const match = body.match(/^["']?([012])["']?$/) ??
    body.match(/"(?:code|claimed|status)"\\s*:\\s*["']?([012])["']?/);
  if (!match) throw new Error("Top Games returned an unrecognized vote response.");
  return Number(match[1]) as 0 | 1 | 2;
}

export async function getTopGamesVoteStatus(username: string) {
  return requestTopGamesCode("check", username);
}

export async function hasRecentTopGamesVoteForUser(guildId: string, userId: string, now = new Date()) {
  const since = new Date(now.getTime() - 2 * 60 * 60 * 1000);
  return prisma.woAVote.findFirst({
    where: {
      guildId,
      discordUserId: userId,
      provider: "topgames",
      providerClaimedAt: { not: null },
      votedAt: { gte: since }
    },
    select: { id: true, votedAt: true }
  });
}

async function performVerifiedTopGamesVote(guildId: string, userId: string, username: string, votedAt: Date) {
  if (await hasRecentTopGamesVoteForUser(guildId, userId, votedAt)) {
    return { recorded: false as const, reason: "user_cooldown" as const };
  }

  const status = await getTopGamesVoteStatus(username);
  if (status === 0) return { recorded: false as const, reason: "waiting" as const };
  if (status === 2) return { recorded: false as const, reason: "already_claimed" as const };

  const externalVoteId = "topgames:" + randomUUID();
  await prisma.woAVote.create({
    data: {
      externalVoteId,
      provider: "topgames",
      providerUsername: username,
      guildId,
      discordUserId: userId,
      votedAt,
      verified: false
    }
  });

  const claimStatus = await requestTopGamesCode("claim-username", username);
  if (claimStatus !== 1) {
    await prisma.woAVote.deleteMany({
      where: { externalVoteId, provider: "topgames", providerClaimedAt: null }
    });
    return { recorded: false as const, reason: claimStatus === 2 ? "already_claimed" as const : "claim_failed" as const };
  }

  await prisma.woAVote.updateMany({
    where: { externalVoteId, provider: "topgames", providerClaimedAt: null },
    data: { verified: true, providerClaimedAt: votedAt }
  });
  return { recorded: true as const, reason: "recorded" as const };
}

/**
 * Coalesce simultaneous checks for the same Discord identity in this process.
 * The provider's successful claim is the source of truth; the local cooldown
 * prevents duplicate claims from repeated panel refreshes.
 */
export function recordVerifiedTopGamesVote(guildId: string, userId: string, username: string, votedAt = new Date()) {
  return topGamesVoteFlights.run(guildId + ":" + userId, () =>
    performVerifiedTopGamesVote(guildId, userId, username, votedAt)
  );
}
