import { timingSafeEqual } from "node:crypto";
import Fastify from "fastify";
import { env } from "../config/env.js";
import { discordDirectoryService } from "../services/discordDirectoryService.js";
import {
  hasRecentTopGamesVoteForUser,
  recordVerifiedTopGamesVote,
  verifyTopGamesVoteTicket
} from "../services/topGamesVoteBridge.js";
import { InMemoryRateLimiter } from "../utils/rateLimit.js";
import { logError } from "../utils/logger.js";

interface DiscordDirectoryQuery {
  guildId?: string;
  roleIds?: string;
}

interface TopGamesBridgeQuery {
  ticket?: string;
  phase?: string;
}

const TOP_GAMES_VOTE_URL = "https://top-games.net/arksa/thewizardsofark";
const voteRateLimiter = new InMemoryRateLimiter();
const VOTE_PAGE_LIMIT = 12;
const VOTE_STATUS_LIMIT = 8;
const VOTE_RATE_WINDOW_MS = 60_000;

function parseRoleIds(value?: string) {
  return value
    ?.split(",")
    .map(roleId => roleId.trim())
    .filter(Boolean) ?? [];
}

function isValidApiKey(candidate: string): boolean {
  const expected = Buffer.from(env.apiKey);
  const provided = Buffer.from(candidate);

  return expected.length === provided.length && timingSafeEqual(expected, provided);
}

function applyVoteRateLimit(
  reply: { header(name: string, value: string): unknown; code(statusCode: number): { send(payload: string): unknown } },
  key: string,
  limit: number
) {
  const result = voteRateLimiter.consume(key, limit, VOTE_RATE_WINDOW_MS);
  if (result.allowed) return false;

  reply.header("Retry-After", String(Math.ceil(result.retryAfterMs / 1000)));
  reply.code(429).send("Too many vote verification requests. Please wait a moment and try again.");
  return true;
}

function topGamesBridgeHtml(ticket: string, username: string) {
  const statusPath = "/vote/topgames/status?ticket=" + encodeURIComponent(ticket) + "&phase=poll";
  const safeUsername = username.replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"
  })[character] ?? character);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>WoA • Top Games Vote</title>
<style>
:root{color-scheme:dark}*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:radial-gradient(ellipse at top,#38205e 0,#171020 48%,#0d0a12 100%);font-family:Inter,system-ui,-apple-system,sans-serif;color:#f5edff}.card{width:min(100%,520px);padding:30px;border:1px solid #8c62b866;border-radius:22px;background:#171020ef;box-shadow:0 24px 80px #0009}.eyebrow{color:#c59bff;font-size:12px;font-weight:800;letter-spacing:.18em}.sigil{font-size:28px;margin:12px 0;color:#d6b5ff}h1{font-size:28px;line-height:1.12;margin:8px 0 14px}p{color:#c9bfd4;line-height:1.6}.steps{padding:14px 16px;border-radius:14px;background:#251a31;color:#e4d9f0;line-height:1.7}.username{display:inline-block;padding:5px 10px;border-radius:8px;background:#38234d;color:#fff;font-weight:800}.vote{display:block;text-align:center;margin-top:20px;padding:15px 18px;border-radius:12px;background:linear-gradient(110deg,#7b3ec4,#b14da8);color:white;font-weight:800;text-decoration:none}.vote[aria-disabled=true]{opacity:.45;pointer-events:none}.status{margin-top:18px;padding:14px;border:1px solid #6e5485;border-radius:12px;color:#e7d8fa;line-height:1.5}.fine{font-size:12px;color:#a99bb6;margin-top:16px}
</style>
</head>
<body>
<main class="card">
<div class="eyebrow">WIZARDS OF ARK • COMMUNITY SUPPORT</div>
<div class="sigil">✦ ✧ ✦</div>
<h1>Cast your vote for WoA</h1>
<p>Your vote is linked to your Discord account through the username below. Enter it exactly on the Top Games vote page.</p>
<div class="steps"><strong>Your Top Games username</strong><br><span class="username">${safeUsername}</span><br><br><strong>How it works</strong><br>1. Open Top Games below.<br>2. Enter the exact username shown above in its optional username field.<br>3. Complete the vote and keep this page open. The bot checks and claims the vote automatically.</div>
<a class="vote" id="voteLink" href="${TOP_GAMES_VOTE_URL}" target="_blank" rel="noopener noreferrer">Open Top Games Vote ↗</a>
<div class="status" id="status" role="status" aria-live="polite">Ready when you are. Complete the vote in the new tab.</div>
<div class="fine">Only a vote confirmed and successfully claimed by Top Games is counted. A username cannot be credited twice for the same vote.</div>
</main>
<script>
const statusBox=document.getElementById("status");
const voteLink=document.getElementById("voteLink");
const statusUrl="${statusPath}";
let polling=false,finished=false,pollCount=0;
async function check(){
  const response=await fetch(statusUrl,{cache:"no-store",credentials:"same-origin"});
  if(!response.ok)throw new Error("Top Games verification is temporarily unavailable. Nothing has been counted.");
  return response.json();
}
async function poll(){
  if(!polling||finished)return;
  pollCount++;
  try{
    const result=await check();
    if(result.status==="confirmed"){
      finished=true;
      statusBox.textContent="✦ Vote confirmed and claimed! Your Top Games total has been updated. You can close this page.";
      voteLink.textContent="Vote confirmed ✓";
      return;
    }
    if(result.status==="cooldown"){
      finished=true;
      statusBox.textContent="Your vote is already recorded for this two-hour window. No duplicate was added.";
      return;
    }
    if(result.status==="already_claimed"){
      finished=true;
      statusBox.textContent="Top Games reports this username's vote was already claimed. It was not added again.";
      return;
    }
    if(result.status==="unavailable")throw new Error("Top Games verification is temporarily unavailable. Nothing has been counted.");
    statusBox.textContent="Waiting for Top Games to confirm your vote… This page checks automatically.";
  }catch(error){
    finished=true;
    statusBox.textContent=error.message||"Vote verification stopped. Nothing has been counted.";
    return;
  }
  if(pollCount>=60){
    finished=true;
    statusBox.textContent="Still waiting for confirmation. Refresh Support WoA to check your total. No unverified vote was counted.";
    return;
  }
  window.setTimeout(poll,10000);
}
voteLink.addEventListener("click",()=>{
  if(polling||finished)return;
  polling=true;
  statusBox.textContent="Top Games opened in a new tab. Enter the exact Discord username shown above, complete the vote, and leave this page open.";
  window.setTimeout(poll,10000);
});
</script>
</body>
</html>`;
}

export function buildApiServer() {
  const app = Fastify({ logger: false, trustProxy: true });

  app.get("/health", async () => ({ ok: true }));

  app.get<{ Querystring: TopGamesBridgeQuery }>("/vote/topgames", async (request, reply) => {
    const ticket = request.query.ticket ?? "";
    const identity = verifyTopGamesVoteTicket(ticket);
    if (!identity) return reply.code(404).type("text/plain").send("This personal vote link has expired. Refresh Support WoA to get a new one.");
    if (applyVoteRateLimit(reply, "page:" + identity.guildId + ":" + identity.userId, VOTE_PAGE_LIMIT)) return;

    return reply
      .header("Cache-Control", "no-store")
      .header("Referrer-Policy", "no-referrer")
      .header("X-Content-Type-Options", "nosniff")
      .header("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
      .type("text/html; charset=utf-8")
      .send(topGamesBridgeHtml(ticket, identity.username));
  });

  app.get<{ Querystring: TopGamesBridgeQuery }>(
    "/vote/topgames/status",
    async (request, reply) => {
      const identity = verifyTopGamesVoteTicket(request.query.ticket ?? "");
      if (!identity) return reply.code(404).send({ status: "expired" });
      if (applyVoteRateLimit(reply, "status:" + identity.guildId + ":" + identity.userId, VOTE_STATUS_LIMIT)) {
        return;
      }

      try {
        if (request.query.phase !== "poll") {
          return reply.code(400).send({ status: "invalid_phase" });
        }

        const recentUserVote = await hasRecentTopGamesVoteForUser(identity.guildId, identity.userId);
        if (recentUserVote) return { status: "cooldown" };

        const recorded = await recordVerifiedTopGamesVote(
          identity.guildId,
          identity.userId,
          identity.username
        );
        if (recorded.recorded) return { status: "confirmed" };
        if (recorded.reason === "user_cooldown") return { status: "cooldown" };
        if (recorded.reason === "already_claimed") return { status: "already_claimed" };
        return { status: "waiting" };
      } catch (error) {
        logError("Top Games username vote verification failed.", error, { guildId: identity.guildId });
        return reply.code(503).send({ status: "unavailable" });
      }
    }
  );

  app.addHook("onRequest", async (request, reply) => {
    if (!request.url.startsWith("/api/")) {
      return;
    }

    const providedKey = request.headers["x-api-key"];

    if (typeof providedKey !== "string" || !isValidApiKey(providedKey)) {
      await reply.code(401).send({ error: "Unauthorized" });
    }
  });

  app.get<{ Querystring: DiscordDirectoryQuery }>("/api/discord/members", async request => {
    const members = await discordDirectoryService.listMembers(request.query.guildId);
    return { data: members };
  });

  app.get<{ Querystring: DiscordDirectoryQuery }>("/api/discord/roles", async request => {
    const roles = await discordDirectoryService.listRoles(request.query.guildId);
    return { data: roles };
  });

  app.get<{ Querystring: DiscordDirectoryQuery }>("/api/discord/council", async request => {
    const roleIds = parseRoleIds(request.query.roleIds);
    const members = await discordDirectoryService.listCouncilMembers(request.query.guildId, roleIds);

    return {
      data: members,
      roleIds: roleIds.length > 0 ? roleIds : undefined
    };
  });

  return app;
}
