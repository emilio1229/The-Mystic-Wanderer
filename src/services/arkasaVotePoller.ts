import { env } from "../config/env.js";
import { prisma } from "../database/prisma.js";
import { logError, logInfo } from "../utils/logger.js";
import {
  getPendingArkasaVoteClaims,
  markArkasaVoteClaimed,
  recordArkasaVote
} from "./woaVotingService.js";

const API_BASE = "https://arkasaserver.com/v1";
const POLL_INTERVAL_MS = 30_000;
const REQUEST_TIMEOUT_MS = 8_000;
const VOTE_VALIDITY_MS = 2 * 60 * 60 * 1000;

type ProviderVote = {
  id: number | string;
  eos_id?: string | null;
  discord_id?: string | null;
  voted_at: number;
  claimed: boolean;
};

type VotesSinceResponse = {
  success?: boolean;
  votes?: ProviderVote[];
  last_id?: number | string;
};

function validDiscordId(value: unknown): value is string {
  return typeof value === "string" && /^\d{17,20}$/.test(value);
}

function validEosId(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{32}$/i.test(value);
}

async function apiRequest(path: string, init: RequestInit = {}) {
  const response = await fetch(API_BASE + path, {
    ...init,
    headers: {
      Authorization: "Bearer " + env.arkasaVoteApiKey,
      ...(init.headers ?? {})
    },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    redirect: "error"
  });
  if (!response.ok) throw new Error("ARK ASA API returned HTTP " + response.status);
  return response;
}

async function resolveDiscordId(eosId: string | null, directDiscordId: string | null) {
  if (directDiscordId) return directDiscordId;
  if (!eosId) return null;

  const response = await fetch(API_BASE + "/players/eos/" + encodeURIComponent(eosId), {
    headers: { Authorization: "Bearer " + env.arkasaVoteApiKey },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    redirect: "error"
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("ARK ASA linked-player lookup returned HTTP " + response.status);

  const data = await response.json() as {
    success?: boolean;
    linked?: boolean;
    player?: { discord_id?: string };
  };
  if (data.success !== true || data.linked !== true) return null;
  return validDiscordId(data.player?.discord_id) ? data.player!.discord_id! : null;
}

async function claimVote(voteId: string) {
  const response = await apiRequest("/votes/" + encodeURIComponent(voteId) + "/claim", {
    method: "POST"
  });
  const result = await response.json() as { success?: boolean; claimed?: number };
  if (result.claimed !== 1 && result.claimed !== 2) {
    throw new Error("ARK ASA did not confirm the vote claim for vote " + voteId);
  }
  await markArkasaVoteClaimed(voteId);
}

async function retryPendingClaims(guildId: string) {
  const pending = await getPendingArkasaVoteClaims(guildId);
  for (const vote of pending) {
    try {
      await claimVote(vote.externalVoteId);
    } catch (error) {
      logError("ARK ASA vote claim will be retried.", error);
    }
  }
}

async function pollOnce(guildId: string) {
  const state = await prisma.woAVotingSyncState.upsert({
    where: { id: "arkasa" },
    create: { id: "arkasa", lastVoteId: BigInt(0) },
    update: {}
  });

  const response = await apiRequest("/votes/since?after_id=" + state.lastVoteId.toString() + "&limit=500");
  const payload = await response.json() as VotesSinceResponse;
  if (payload.success === false || !Array.isArray(payload.votes) || payload.last_id === undefined) {
    throw new Error("ARK ASA vote feed returned an invalid response.");
  }

  let recordedCount = 0;
  let linkedCount = 0;
  let rewardedCount = 0;

  for (const vote of payload.votes) {
    if ((typeof vote.id !== "number" && typeof vote.id !== "string") ||
        (typeof vote.id === "number" && (!Number.isSafeInteger(vote.id) || vote.id <= 0)) ||
        (typeof vote.id === "string" && !/^\d{1,128}$/.test(vote.id)) ||
        !Number.isSafeInteger(vote.voted_at) || vote.voted_at <= 0 ||
        typeof vote.claimed !== "boolean") {
      throw new Error("ARK ASA vote feed contained a malformed vote; cursor was not advanced.");
    }

    const voteId = String(vote.id);
    const eosId = validEosId(vote.eos_id) ? vote.eos_id.toLowerCase() : null;
    const directDiscordId = validDiscordId(vote.discord_id) ? vote.discord_id : null;
    // The authenticated /votes/since feed contains accepted votes; its documented
    // schema has no `verified` property. Do not reject valid votes for that absent field.
    const verified = true;
    const discordUserId = await resolveDiscordId(eosId, directDiscordId);
    if (discordUserId) linkedCount++;
    const votedAt = new Date(vote.voted_at * 1000);
    if (!Number.isFinite(votedAt.getTime()) || votedAt.getTime() > Date.now() + 5 * 60 * 1000) {
      throw new Error("ARK ASA vote feed contained an invalid timestamp; cursor was not advanced.");
    }

    const eligibleForXp = verified && !vote.claimed && Boolean(discordUserId) &&
      Date.now() - votedAt.getTime() <= VOTE_VALIDITY_MS;

    const recorded = await recordArkasaVote({
      guildId,
      voteId,
      discordUserId,
      eosId,
      votedAt,
      verified,
      awardXp: eligibleForXp,
      providerClaimed: vote.claimed
    });

    if (recorded.recorded) recordedCount++;
    if (recorded.xpAwarded > 0) {
      rewardedCount++;
      try {
        await claimVote(voteId);
        logInfo("Verified WoA vote rewarded.", { voteId, discordUserId, xp: recorded.xpAwarded });
      } catch (error) {
        // XP is committed once; the database-backed pending-claim retry prevents
        // duplicate XP if the provider is temporarily unavailable.
        logError("WoA vote XP was recorded; provider claim will be retried.", error);
      }
    }
  }

  const nextId = BigInt(String(payload.last_id));
  if (nextId < state.lastVoteId) throw new Error("ARK ASA vote cursor moved backwards.");
  if (nextId > state.lastVoteId) {
    await prisma.woAVotingSyncState.update({
      where: { id: "arkasa" },
      data: { lastVoteId: nextId }
    });
  }
  await retryPendingClaims(guildId);
  logInfo("ARK ASA vote sync completed.", {
    received: payload.votes.length,
    recorded: recordedCount,
    linked: linkedCount,
    rewarded: rewardedCount,
    cursor: nextId.toString()
  });
}

export function startArkasaVotePolling() {
  const configuredGuilds = env.allowedGuildIds.length > 0 ? env.allowedGuildIds : env.guildIds;
  if (!env.arkasaVoteApiKey || !env.woaVotingGuildId ||
      !configuredGuilds.includes(env.woaVotingGuildId)) {
    logInfo("ARK ASA vote polling is disabled; configure the API key and a valid WoA voting guild.");
    return () => undefined;
  }

  let stopped = false;
  let running = false;
  const run = async () => {
    if (stopped || running) return;
    running = true;
    try {
      await pollOnce(env.woaVotingGuildId!);
    } catch (error) {
      logError("ARK ASA vote polling failed; the saved cursor will be retried.", error);
    } finally {
      running = false;
    }
  };

  void run();
  const timer = setInterval(() => { void run(); }, POLL_INTERVAL_MS);
  timer.unref();
  logInfo("ARK ASA verified vote polling started.", { intervalSeconds: POLL_INTERVAL_MS / 1000 });

  return () => {
    stopped = true;
    clearInterval(timer);
  };
}
