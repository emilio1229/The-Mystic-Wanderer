import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import { env } from "../config/env.js";
import { prisma } from "../database/prisma.js";

const TOP_GAMES_API = "https://api.top-games.net/v1/votes/check-ip";
const TICKET_TTL_MS = 30 * 60 * 1000;

type TicketPayload = {
  guildId: string;
  userId: string;
  expiresAt: number;
  nonce: string;
};

function sign(value: string) {
  return createHmac("sha256", env.token).update(value).digest("base64url");
}

export function createTopGamesVoteTicket(guildId: string, userId: string, now = Date.now()) {
  const payload: TicketPayload = {
    guildId,
    userId,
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

export async function hasTopGamesVoteFromIp(ip: string) {
  if (!env.topGamesApiKey) throw new Error("Top Games API key is not configured.");
  if (!isIP(ip)) throw new Error("The request did not include a valid client IP.");

  const query = "server_token=" + encodeURIComponent(env.topGamesApiKey) +
    "&ip=" + encodeURIComponent(ip);
  const response = await fetch(TOP_GAMES_API + "?" + query, {
    signal: AbortSignal.timeout(8000),
    redirect: "error",
    headers: { Accept: "application/json" }
  });

  let payload: { code?: number | string };
  try {
    payload = await response.json() as { code?: number | string };
  } catch {
    throw new Error("Top Games returned an unreadable vote-check response.");
  }

  if (response.status === 401 || response.status === 403 || response.status >= 500 || payload.code === undefined) {
    throw new Error("Top Games vote-check API is temporarily unavailable.");
  }

  return Number(payload.code) === 200;
}

export async function recordVerifiedTopGamesVote(guildId: string, userId: string, ip: string, votedAt = new Date()) {
  if (!isIP(ip)) throw new Error("The request did not include a valid client IP.");

  // Keep no raw IP address. The keyed hash is only used to enforce Top-Games' IP cooldown.
  const ipHash = createHmac("sha256", env.token).update("topgames-ip:" + ip).digest("hex");
  const cooldownStart = new Date(votedAt.getTime() - 2 * 60 * 60 * 1000);
  const recentNetworkVote = await prisma.woAVote.findFirst({
    where: {
      guildId,
      provider: "topgames",
      providerUsername: ipHash,
      votedAt: { gte: cooldownStart }
    },
    select: { id: true }
  });
  if (recentNetworkVote) return { recorded: false as const, reason: "network_cooldown" as const };

  // A two-hour bucket gives a deterministic unique key for concurrent polls.
  // The rolling database check above enforces the actual two-hour cooldown.
  const bucket = Math.floor(votedAt.getTime() / (2 * 60 * 60 * 1000));
  const externalVoteId = "topgames:" + createHash("sha256")
    .update(guildId + ":" + ipHash + ":" + bucket)
    .digest("hex");

  try {
    await prisma.woAVote.create({
      data: {
        externalVoteId,
        provider: "topgames",
        providerUsername: ipHash,
        guildId,
        discordUserId: userId,
        votedAt,
        verified: true,
        providerClaimedAt: votedAt
      }
    });
    return { recorded: true as const, reason: "recorded" as const };
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      return { recorded: false as const, reason: "already_counted" as const };
    }
    throw error;
  }
}
