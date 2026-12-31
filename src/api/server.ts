import { timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import Fastify from "fastify";
import { env } from "../config/env.js";
import { discordDirectoryService } from "../services/discordDirectoryService.js";
import {
  hasRecentTopGamesVoteForUser,
  hasTopGamesVoteFromIp,
  recordVerifiedTopGamesVote,
  verifyTopGamesVoteTicket
} from "../services/topGamesVoteBridge.js";
import { logError } from "../utils/logger.js";

interface DiscordDirectoryQuery {
  guildId?: string;
  roleIds?: string;
}

interface TopGamesBridgeParams {
  ticket: string;
}

interface TopGamesBridgeQuery {
  phase?: string;
}

const TOP_GAMES_VOTE_URL = "https://top-games.net/arksa/vote/thewizardsofark";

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

function topGamesBridgeHtml(ticket: string) {
  const statusPath = "/vote/topgames/" + ticket + "/status";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>WoA • Top Games Vote</title>
<style>
:root{color-scheme:dark}*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:radial-gradient(ellipse at top,#38205e 0,#171020 48%,#0d0a12 100%);font-family:Inter,system-ui,-apple-system,sans-serif;color:#f5edff}.card{width:min(100%,520px);padding:30px;border:1px solid #8c62b866;border-radius:22px;background:#171020eF;box-shadow:0 24px 80px #0009}.eyebrow{color:#c59bff;font-size:12px;font-weight:800;letter-spacing:.18em}.sigil{font-size:28px;margin:12px 0;color:#d6b5ff}h1{font-size:28px;line-height:1.12;margin:8px 0 14px}p{color:#c9bfd4;line-height:1.6}.steps{padding:14px 16px;border-radius:14px;background:#251a31;color:#e4d9f0;line-height:1.7}.vote{display:block;text-align:center;margin-top:20px;padding:15px 18px;border-radius:12px;background:linear-gradient(110deg,#7b3ec4,#b14da8);color:white;font-weight:800;text-decoration:none}.vote[aria-disabled=true]{opacity:.45;pointer-events:none}.status{margin-top:18px;padding:14px;border:1px solid #6e5485;border-radius:12px;color:#e7d8fa;line-height:1.5}.fine{font-size:12px;color:#a99bb6;margin-top:16px}
</style>
</head>
<body>
<main class="card">
<div class="eyebrow">WIZARDS OF ARK • COMMUNITY SUPPORT</div>
<div class="sigil">✦ ✧ ✦</div>
<h1>Cast your vote for WoA</h1>
<p>Vote on Top Games and this page will automatically watch for the site's confirmation. No player-name linking and no manual check button.</p>
<div class="steps"><strong>How it works</strong><br>1. Open Top Games below (it opens in a new tab).<br>2. Complete the vote on Top Games.<br>3. Leave this page open. Your WoA vote total updates as soon as the site confirms it.</div>
<a class="vote" id="voteLink" href="${TOP_GAMES_VOTE_URL}" target="_blank" rel="noopener noreferrer" aria-disabled="true">Checking vote eligibility…</a>
<div class="status" id="status" role="status" aria-live="polite">Checking whether this connection is ready to vote…</div>
<div class="fine">Top Games verifies votes by network address. A shared connection can only be credited once per two-hour window. Do not share this personal vote link.</div>
</main>
<script>
const statusBox=document.getElementById("status");
const voteLink=document.getElementById("voteLink");
const statusUrl="${statusPath}";
let polling=false;
let finished=false;
let pollCount=0;
async function check(phase){
  const response=await fetch(statusUrl+"?phase="+phase,{cache:"no-store",credentials:"same-origin"});
  if(!response.ok)throw new Error("Vote verification is temporarily unavailable.");
  return response.json();
}
function enableVote(message){
  voteLink.setAttribute("aria-disabled","false");
  voteLink.textContent="Open Top Games Vote ↗";
  statusBox.textContent=message;
}
async function initialize(){
  try{
    const result=await check("baseline");
    if(result.status==="ready"){
      enableVote("Ready to vote. Open Top Games in the new tab, finish the vote, and keep this page open. We'll detect it automatically.");
      return;
    }
    if(result.status==="cooldown"){
      statusBox.textContent="Your last Top Games vote is already recorded. The next WoA vote becomes available after the two-hour cooldown.";
      voteLink.textContent="Vote cooldown active";
      return;
    }
    if(result.status==="recent_vote"){
      statusBox.textContent="Top Games already sees a recent vote from this network. To prevent a false credit or duplicate, WoA will not count it as a new vote. Try again after the site's two-hour cooldown.";
      voteLink.textContent="Recent network vote detected";
      return;
    }
    throw new Error("Top Games verification is not ready.");
  }catch(error){
    statusBox.textContent=error.message||"Top Games verification is temporarily unavailable. Nothing has been counted.";
    voteLink.setAttribute("aria-disabled","false");
    voteLink.textContent="Open Top Games Vote ↗";
  }
}
async function poll(){
  if(!polling||finished)return;
  pollCount++;
  try{
    const result=await check("poll");
    if(result.status==="confirmed"){
      finished=true;
      statusBox.textContent="✦ Vote confirmed! Your Top Games total has been updated automatically. You can close this page.";
      voteLink.textContent="Vote confirmed ✓";
      return;
    }
    if(result.status==="network_cooldown"){
      finished=true;
      statusBox.textContent="Top Games detected a recent vote from this network, but it was already counted. No duplicate was added.";
      return;
    }
    if(result.status==="unavailable"){
      throw new Error("Top Games verification is temporarily unavailable. Nothing was counted.");
    }
    statusBox.textContent="Waiting for Top Games to confirm your vote… This page checks automatically.";
  }catch(error){
    finished=true;
    statusBox.textContent=error.message||"Vote verification stopped. Nothing has been counted.";
    return;
  }
  if(pollCount>=60){
    finished=true;
    statusBox.textContent="Still waiting for confirmation. If you completed the vote, refresh this WoA page and check your total. No unverified vote was counted.";
    return;
  }
  window.setTimeout(poll,10000);
}
voteLink.addEventListener("click",()=>{
  if(voteLink.getAttribute("aria-disabled")==="true"||polling||finished)return;
  polling=true;
  statusBox.textContent="Top Games opened in a new tab. Complete the vote there; this page is now checking automatically.";
  window.setTimeout(poll,10000);
});
initialize();
</script>
</body>
</html>`;
}

export function buildApiServer() {
  const app = Fastify({ logger: false, trustProxy: true });

  app.get("/health", async () => ({ ok: true }));

  app.get<{ Params: TopGamesBridgeParams }>("/vote/topgames/:ticket", async (request, reply) => {
    const identity = verifyTopGamesVoteTicket(request.params.ticket);
    if (!identity) return reply.code(404).type("text/plain").send("This personal vote link has expired. Refresh Support WoA to get a new one.");

    return reply
      .header("Cache-Control", "no-store")
      .header("Referrer-Policy", "no-referrer")
      .header("X-Content-Type-Options", "nosniff")
      .header("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'")
      .type("text/html; charset=utf-8")
      .send(topGamesBridgeHtml(request.params.ticket));
  });

  app.get<{ Params: TopGamesBridgeParams; Querystring: TopGamesBridgeQuery }>(
    "/vote/topgames/:ticket/status",
    async (request, reply) => {
      const identity = verifyTopGamesVoteTicket(request.params.ticket);
      if (!identity) return reply.code(404).send({ status: "expired" });
      if (!isIP(request.ip)) return reply.code(400).send({ status: "unavailable" });

      try {
        if (request.query.phase === "baseline") {
          const recentUserVote = await hasRecentTopGamesVoteForUser(identity.guildId, identity.userId);
          if (recentUserVote) return { status: "cooldown" };
          const recentNetworkVote = await hasTopGamesVoteFromIp(request.ip);
          return { status: recentNetworkVote ? "recent_vote" : "ready" };
        }

        if (request.query.phase !== "poll") {
          return reply.code(400).send({ status: "invalid_phase" });
        }

        const recentUserVote = await hasRecentTopGamesVoteForUser(identity.guildId, identity.userId);
        if (recentUserVote) return { status: "confirmed" };

        const providerConfirmed = await hasTopGamesVoteFromIp(request.ip);
        if (!providerConfirmed) return { status: "waiting" };

        const recorded = await recordVerifiedTopGamesVote(identity.guildId, identity.userId, request.ip);
        return { status: recorded.recorded ? "confirmed" : "network_cooldown" };
      } catch (error) {
        logError("Top Games automatic vote verification failed.", error, { guildId: identity.guildId });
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
