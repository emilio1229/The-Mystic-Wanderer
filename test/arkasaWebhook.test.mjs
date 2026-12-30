import test from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import { registerArkasaVoteWebhook } from "../dist/api/arkasaVoteWebhook.js";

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
