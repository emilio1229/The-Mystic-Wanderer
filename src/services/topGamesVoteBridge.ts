import { createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { env } from "../config/env.js";
import { prisma } from "../database/prisma.js";
import { SingleFlight } from "../utils/singleFlight.js";

const TOP_GAMES_API = "https://api.top-games.net/v1/votes/";
const TICKET_TTL_MS = 30 * 60 * 1000;
const topGamesVoteFlights = new SingleFlight();

type TicketPayload = {
  guildId: string;
  userId: string;
  username: string;
  expiresAt: number;
  nonce: string;
};

function isValidTopGamesUsername(value: string) {
  return value.length >= 2 && value.length <= 64 &&
    value.trim().length >= 2 && !Array.from(value).some(character => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127);
}

function sign(value: string) {
  return createHmac("sha256", env.topGamesTicketSecret).update(value).digest("base64url");
}


export function createTopGamesVoteTicket(guildId: string, userId: string, username: string, now = Date.now()) {
  const payload: TicketPayload = {
    guildId,
    userId,
    username,
    expiresAt: now + TICKET_TTL_MS,
    nonce: randomBytes(12).toString("hex")
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return encoded + "." + sign(encoded);
}

export function verifyTopGamesVoteTicket(ticket: string, now = Date.now()): TicketPayload | null {
  const [encoded, signature, extra] = ticket.split(".");
  if (!encoded || !signature || extra !== undefined) return null;

  const expected = Buffer.from(sign(encoded));
  const provided = Buffer.from(signature);
  if (expected.length !== provided.length || !timingSafeEqual(expected, provided)) return null;

  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as Partial<TicketPayload>;
    if (typeof payload.guildId !== "string" || !/^\d{17,20}$/.test(payload.guildId) ||
        typeof payload.userId !== "string" || !/^\d{17,20}$/.test(payload.userId) ||
        typeof payload.username !== "string" || !isValidTopGamesUsername(payload.username) ||
        typeof payload.expiresAt !== "number" || !Number.isSafeInteger(payload.expiresAt) ||
        payload.expiresAt <= now || payload.expiresAt > now + TICKET_TTL_MS + 60_000 ||
        typeof payload.nonce !== "string" || !/^[a-f0-9]{24}$/.test(payload.nonce)) {
      return null;
    }
    return payload as TicketPayload;
  } catch {
    return null;
  }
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

  // Top Games' username API returns: 0 = no vote, 1 = unclaimed vote, 2 = already claimed.
  const match = body.match(/^[\"']?([012])[\"']?$/) ??
    body.match(/"(?:code|claimed|status)"\s*:\s*[\"']?([012])[\"']?/);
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
    return { recorded: false as const, reason: claimStatus === 2 ? "already_claimed" as const : "claim_failed" as const };
  }

  await prisma.woAVote.updateMany({
    where: { externalVoteId, provider: "topgames", providerClaimedAt: null },
    data: { verified: true, providerClaimedAt: votedAt }
  });
  return { recorded: true as const, reason: "recorded" as const };
}

/**
 * Coalesce simultaneous polls for the same Discord identity in this process.
 * The provider claim remains the source of truth; this prevents local request races.
 */
export function recordVerifiedTopGamesVote(guildId: string, userId: string, username: string, votedAt = new Date()) {
  return topGamesVoteFlights.run(guildId + ":" + userId, () =>
    performVerifiedTopGamesVote(guildId, userId, username, votedAt)
  );
}
