import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import Fastify from "fastify";

process.env.ARKASA_VOTE_WEBHOOK_SECRET = "test-webhook-secret";
const { registerArkasaVoteWebhook } = await import("../dist/api/arkasaVoteWebhook.js");

function signedHeaders(body, timestamp = Math.floor(Date.now() / 1000).toString()) {
  const signature = "sha256=" + createHmac("sha256", process.env.ARKASA_VOTE_WEBHOOK_SECRET)
    .update(timestamp + "." + body)
    .digest("hex");
  return { "x-vote-timestamp": timestamp, "x-vote-signature": signature };
}

async function withWebhook(run) {
  const app = Fastify({ logger: false });
  registerArkasaVoteWebhook(app);
  try {
    await run(app);
  } finally {
    await app.close();
  }
}

test("the webhook raw-body parser does not change JSON parsing for other API routes", async () => {
  await withWebhook(async app => {
    app.post("/normal-json", async request => ({ body: request.body }));
    const response = await app.inject({
      method: "POST",
      url: "/normal-json",
      headers: { "content-type": "application/json" },
      payload: { hello: "world" }
    });
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.json(), { body: { hello: "world" } });
  });
});

test("the webhook accepts a correctly signed provider test event", async () => {
  await withWebhook(async app => {
    const body = JSON.stringify({ event: "test" });
    const response = await app.inject({
      method: "POST",
      url: "/webhooks/arkasa/vote",
      headers: { "content-type": "application/json", ...signedHeaders(body) },
      payload: Buffer.from(body)
    });
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.json(), { ok: true, test: true });
  });
});

test("the webhook rejects an invalid signature", async () => {
  await withWebhook(async app => {
    const body = JSON.stringify({ event: "test" });
    const response = await app.inject({
      method: "POST",
      url: "/webhooks/arkasa/vote",
      headers: { "content-type": "application/json", ...signedHeaders(body), "x-vote-signature": "sha256=invalid" },
      payload: Buffer.from(body)
    });
    assert.equal(response.statusCode, 401);
  });
});

test("the webhook rejects stale signed requests", async () => {
  await withWebhook(async app => {
    const body = JSON.stringify({ event: "test" });
    const staleTimestamp = (Math.floor(Date.now() / 1000) - 301).toString();
    const response = await app.inject({
      method: "POST",
      url: "/webhooks/arkasa/vote",
      headers: { "content-type": "application/json", ...signedHeaders(body, staleTimestamp) },
      payload: Buffer.from(body)
    });
    assert.equal(response.statusCode, 401);
  });
});

test("the webhook ignores provider link and unlink events instead of treating them as votes", async () => {
  await withWebhook(async app => {
    const body = JSON.stringify({ event: "player_linked", player: { discord_id: "123456789012345678" } });
    const response = await app.inject({
      method: "POST",
      url: "/webhooks/arkasa/vote",
      headers: { "content-type": "application/json", ...signedHeaders(body) },
      payload: Buffer.from(body)
    });
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.json(), { ok: true, ignored: true });
  });
});

test("the webhook ignores votes without a linked EOS or Discord identity", async () => {
  await withWebhook(async app => {
    const body = JSON.stringify({
      event: "vote",
      server: { slug: "thewizardsofark" },
      vote: { id: 42, playername: "Unlinked player", eos_id: null, voted_at: Math.floor(Date.now() / 1000) }
    });
    const response = await app.inject({
      method: "POST",
      url: "/webhooks/arkasa/vote",
      headers: { "content-type": "application/json", ...signedHeaders(body) },
      payload: Buffer.from(body)
    });
    assert.equal(response.statusCode, 200);
    assert.equal(response.json().xpAwarded, undefined);
    assert.equal(response.json().reason, "vote is not verifiably linked");
  });
});

test("the webhook rejects votes for a different server slug", async () => {
  await withWebhook(async app => {
    const body = JSON.stringify({
      event: "vote",
      server: { slug: "not-woa" },
      vote: { id: 42, discord_id: "123456789012345678", voted_at: Math.floor(Date.now() / 1000) }
    });
    const response = await app.inject({
      method: "POST",
      url: "/webhooks/arkasa/vote",
      headers: { "content-type": "application/json", ...signedHeaders(body) },
      payload: Buffer.from(body)
    });
    assert.equal(response.statusCode, 403);
  });
});

test("the webhook enforces a small request body limit", async () => {
  await withWebhook(async app => {
    const body = JSON.stringify({ event: "test", padding: "x".repeat(20 * 1024) });
    const response = await app.inject({
      method: "POST",
      url: "/webhooks/arkasa/vote",
      headers: { "content-type": "application/json" },
      payload: Buffer.from(body)
    });
    assert.equal(response.statusCode, 413);
  });
});

test("the webhook rejects malformed provider vote IDs and non-boolean verification flags", async () => {
  await withWebhook(async app => {
    for (const vote of [
      { id: 42.5, discord_id: "123456789012345678", voted_at: Math.floor(Date.now() / 1000) },
      { id: "vote-42", discord_id: "123456789012345678", voted_at: Math.floor(Date.now() / 1000) },
      { id: 42, discord_id: "123456789012345678", voted_at: Math.floor(Date.now() / 1000), verified: "false" }
    ]) {
      const body = JSON.stringify({ event: "vote", server: { slug: "thewizardsofark" }, vote });
      const response = await app.inject({
        method: "POST",
        url: "/webhooks/arkasa/vote",
        headers: { "content-type": "application/json", ...signedHeaders(body) },
        payload: Buffer.from(body)
      });
      assert.equal(response.statusCode, 400);
    }
  });
});
