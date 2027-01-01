import test from "node:test";
import assert from "node:assert/strict";
import { SingleFlight } from "../dist/utils/singleFlight.js";

test("coalesces simultaneous operations for the same identity", async () => {
  const flights = new SingleFlight();
  let calls = 0;
  let release;
  const operation = () => {
    calls += 1;
    return new Promise(resolve => { release = resolve; });
  };

  const first = flights.run("guild:user", operation);
  const second = flights.run("guild:user", operation);
  await Promise.resolve();
  assert.equal(calls, 1);
  release("claimed");
  assert.equal(await first, "claimed");
  assert.equal(await second, "claimed");
});

test("allows different identities to run independently", async () => {
  const flights = new SingleFlight();
  let calls = 0;
  const operation = async () => ++calls;
  const [first, second] = await Promise.all([
    flights.run("guild:user-1", operation),
    flights.run("guild:user-2", operation)
  ]);
  assert.equal(first, 1);
  assert.equal(second, 2);
});
