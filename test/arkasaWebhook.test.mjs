import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import Fastify from "fastify";

process.env.ARKASA_VOTE_WEBHOOK_SECRET = "test-webhook-secret";
const { registerArkasaVoteWebhook } = await import("../dist/api/arkasaVoteWebhook.js");

function signedHeaders(body) {
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const signature = "sha256=" + createHmac("sha256", process.env.ARKASA_VOTE_WEBHOOK_SECRET)
    .update(timestamp + "." + body)
    .digest("hex");
  return { "x-vote-timestamp": timestamp, "x-vote-signature": signature };
}

test("the webhook raw-body parser does not change JSON parsing for other API routes", async () => {
  const app = Fastify({ logger: false });
  registerArkasaVoteWebhook(app);
  app.post("/normal-json", async request => ({ body: request.body }));

  try {
    const response = await app.inject({
      method: "POST",
      url: "/normal-json",
      headers: { "content-type": "application/json" },
      payload: { hello: "world" }
    });
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.json(), { body: { hello: "world" } });
  } finally {
    await app.close();
  }
});

test("the webhook accepts a correctly signed test event", async () => {
  const app = Fastify({ logger: false });
  registerArkasaVoteWebhook(app);
  const body = JSON.stringify({ event: "test" });

  try {
    const response = await app.inject({
      method: "POST",
      url: "/webhooks/arkasa/vote",
      headers: { "content-type": "application/json", ...signedHeaders(body) },
      payload: Buffer.from(body)
    });
    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.json(), { ok: true, test: true });
  } finally {
    await app.close();
  }
});

test("the webhook rejects an invalid signature", async () => {
  const app = Fastify({ logger: false });
  registerArkasaVoteWebhook(app);
  const body = JSON.stringify({ event: "test" });

  try {
    const response = await app.inject({
      method: "POST",
      url: "/webhooks/arkasa/vote",
      headers: { "content-type": "application/json", ...signedHeaders(body), "x-vote-signature": "sha256=invalid" },
      payload: Buffer.from(body)
    });
    assert.equal(response.statusCode, 401);
  } finally {
    await app.close();
  }
});
