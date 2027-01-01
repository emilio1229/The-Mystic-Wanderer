import test, { after } from "node:test";
import assert from "node:assert/strict";

process.env.TOP_GAMES_API_KEY = "test-top-games-server-token";
const originalFetch = globalThis.fetch;
const { getTopGamesVoteStatus } = await import("../dist/services/topGamesVoteBridge.js");

after(() => {
  globalThis.fetch = originalFetch;
});

test("Top Games username status accepts the three documented provider codes", async () => {
  const requested = [];
  globalThis.fetch = async (input, init) => {
    requested.push({ url: String(input), init });
    const code = requested.length - 1;
    return new Response(String(code), { status: 200 });
  };

  assert.equal(await getTopGamesVoteStatus("WoAPlayer"), 0);
  assert.equal(await getTopGamesVoteStatus("WoAPlayer"), 1);
  assert.equal(await getTopGamesVoteStatus("WoAPlayer"), 2);

  assert.equal(requested.length, 3);
  for (const request of requested) {
    const url = new URL(request.url);
    assert.equal(url.origin, "https://api.top-games.net");
    assert.equal(url.pathname, "/v1/votes/check");
    assert.equal(url.searchParams.get("server_token"), "test-top-games-server-token");
    assert.equal(url.searchParams.get("playername"), "WoAPlayer");
    assert.equal(request.init.redirect, "error");
  }
});

test("Top Games status rejects invalid usernames before making a request", async () => {
  let called = false;
  globalThis.fetch = async () => {
    called = true;
    return new Response("1", { status: 200 });
  };

  await assert.rejects(getTopGamesVoteStatus(" "), /username is not valid/i);
  assert.equal(called, false);
});

test("Top Games status rejects unknown provider responses", async () => {
  globalThis.fetch = async () => new Response("unexpected", { status: 200 });
  await assert.rejects(getTopGamesVoteStatus("WoAPlayer"), /unrecognized vote response/i);
});
