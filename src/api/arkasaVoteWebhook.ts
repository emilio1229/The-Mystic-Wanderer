import { createHmac, timingSafeEqual } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { env } from "../config/env.js";
import { recordArkasaVote } from "../services/woaVotingService.js";
import { logError } from "../utils/logger.js";

type ArkasaVotePayload = {
  event?: string;
  server?: { slug?: string };
  vote?: {
    id?: number | string;
    eos_id?: string | null;
    discord_id?: string | null;
    voted_at?: number;
    verified?: boolean;
  };
};

const WEBHOOK_BODY_LIMIT = 16 * 1024;

async function resolveDiscordId(eosId: string | null, directDiscordId: string | null) {
  if (directDiscordId) return directDiscordId;
  if (!eosId || !env.arkasaVoteApiKey) return null;

  const response = await fetch("https://arkasaserver.com/v1/players/eos/" + encodeURIComponent(eosId), {
    headers: { Authorization: "Bearer " + env.arkasaVoteApiKey },
    signal: AbortSignal.timeout(2500),
    redirect: "error"
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("ARK ASA player lookup returned HTTP " + response.status);

  const data = await response.json() as { success?: boolean; linked?: boolean; player?: { discord_id?: string } };
  if (data.success !== true || data.linked !== true) return null;
  const discordId = data.player?.discord_id;
  return typeof discordId === "string" && /^\d{17,20}$/.test(discordId) ? discordId : null;
}

export function registerArkasaVoteWebhook(app: FastifyInstance) {
  // Fastify plugins are encapsulated: raw-body parsing is limited to this
  // webhook and cannot change JSON handling for the bot's existing API routes.
  app.register(async function arkasaVoteRoutes(scope) {
    scope.removeContentTypeParser("application/json");
    scope.addContentTypeParser("application/json", { parseAs: "buffer" }, (_request, body, done) => {
      done(null, body);
    });

    scope.post("/webhooks/arkasa/vote", { bodyLimit: WEBHOOK_BODY_LIMIT }, async (request, reply) => {
      if (!env.arkasaVoteWebhookSecret) {
        return reply.code(503).send({ error: "Voting webhook is not configured" });
      }
      if (!Buffer.isBuffer(request.body)) {
        return reply.code(400).send({ error: "Expected raw JSON body" });
      }

      const timestamp = request.headers["x-vote-timestamp"];
      const signature = request.headers["x-vote-signature"];
      if (typeof timestamp !== "string" || typeof signature !== "string" || !/^\d{10}$/.test(timestamp)) {
        return reply.code(401).send({ error: "Invalid signature headers" });
      }

      const timestampSeconds = Number(timestamp);
      if (!Number.isSafeInteger(timestampSeconds) || Math.abs(Date.now() / 1000 - timestampSeconds) > 300) {
        return reply.code(401).send({ error: "Expired webhook timestamp" });
      }

      const expected = "sha256=" + createHmac("sha256", env.arkasaVoteWebhookSecret)
        .update(timestamp + "." + request.body.toString("utf8"))
        .digest("hex");
      const expectedBuffer = Buffer.from(expected);
      const providedBuffer = Buffer.from(signature);
      if (expectedBuffer.length !== providedBuffer.length || !timingSafeEqual(expectedBuffer, providedBuffer)) {
        return reply.code(401).send({ error: "Invalid webhook signature" });
      }

      let payload: ArkasaVotePayload;
      try {
        payload = JSON.parse(request.body.toString("utf8")) as ArkasaVotePayload;
      } catch {
        return reply.code(400).send({ error: "Invalid JSON payload" });
      }

      if (payload.event === "test") return reply.code(200).send({ ok: true, test: true });
      if (payload.event !== "vote") return reply.code(200).send({ ok: true, ignored: true });

      if (typeof payload.server?.slug !== "string" ||
          payload.server.slug.toLowerCase() !== env.arkasaServerSlug.toLowerCase()) {
        return reply.code(403).send({ error: "Webhook server does not match configured WoA server" });
      }

      const vote = payload.vote;
      if (!vote || (typeof vote.id !== "string" && typeof vote.id !== "number") ||
          (typeof vote.id === "number" ? (!Number.isSafeInteger(vote.id) || vote.id <= 0) : !/^\\d{1,128}$/.test(vote.id.trim())) ||
          (vote.verified !== undefined && typeof vote.verified !== "boolean") ||
          typeof vote.voted_at !== "number" || !Number.isSafeInteger(vote.voted_at) || vote.voted_at <= 0) {
        return reply.code(400).send({ error: "Invalid vote payload" });
      }

      const eosId = typeof vote.eos_id === "string" && /^[0-9a-f]{32}$/i.test(vote.eos_id)
        ? vote.eos_id.toLowerCase()
        : null;
      const directDiscordId = typeof vote.discord_id === "string" && /^\d{17,20}$/.test(vote.discord_id)
        ? vote.discord_id
        : null;
      if (!eosId && !directDiscordId) {
        return reply.code(200).send({ ok: true, ignored: true, reason: "vote is not verifiably linked" });
      }

      const configuredGuilds = env.allowedGuildIds.length > 0 ? env.allowedGuildIds : env.guildIds;
      if (!env.woaVotingGuildId || !configuredGuilds.includes(env.woaVotingGuildId)) {
        return reply.code(503).send({ error: "WOA_VOTING_GUILD_ID must match a configured WoA guild" });
      }
      if (eosId && !directDiscordId && !env.arkasaVoteApiKey) {
        return reply.code(503).send({ error: "ARK ASA API key is not configured" });
      }

      const votedAt = new Date(vote.voted_at * 1000);
      if (!Number.isFinite(votedAt.getTime()) || votedAt.getTime() > Date.now() + 5 * 60 * 1000) {
        return reply.code(400).send({ error: "Invalid vote timestamp" });
      }

      try {
        // Transient API failures throw so the ranking site retries the webhook;
        // a genuine 404 simply means there is no Discord identity to award.
        const discordUserId = await resolveDiscordId(eosId, directDiscordId);
        const result = await recordArkasaVote({
          guildId: env.woaVotingGuildId,
          voteId: String(vote.id).trim(),
          discordUserId,
          votedAt,
          verified: vote.verified !== false
        });
        return reply.code(200).send({ ok: true, duplicate: !result.recorded, xpAwarded: result.xpAwarded });
      } catch (error) {
        logError("ARK ASA vote webhook processing failed.", error);
        return reply.code(500).send({ error: "Vote processing failed" });
      }
    });
  });
}
