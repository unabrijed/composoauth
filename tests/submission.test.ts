import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { SubmissionClient } from "../src/lib/submission";

const details = { provider: " Example ", task: " read issues ", audience: "external" as const };
function storage() {
  const data = new Map<string, string>();
  return { getItem: (key: string) => data.get(key) || null, setItem: (key: string, value: string) => { data.set(key, value); }, removeItem: (key: string) => { data.delete(key); } };
}
function successfulResponse() {
  const id = randomUUID();
  return Response.json({ id, url: `/guides/${id}` }, { status: 202 });
}

test("the default transport calls browser fetch with its global receiver", async (t) => {
  const saved = storage();
  const key = randomUUID();
  saved.setItem("oauth-launchpad:pending-submission", JSON.stringify({
    fingerprint: JSON.stringify({ provider: "Example", task: "read issues", audience: "external" }), key,
  }));
  let requests = 0;
  t.mock.method(globalThis, "fetch", function (this: unknown, input: Parameters<typeof fetch>[0], options?: RequestInit) {
    // Browser fetch checks its receiver; Node's fetch and arrow-function fakes do not.
    if (this !== globalThis) throw new TypeError("Failed to execute 'fetch' on 'Window': Illegal invocation");
    requests++;
    assert.equal(input, "/api/runs");
    assert.equal(options?.method, "POST");
    assert.equal(JSON.parse(options!.body as string).idempotencyKey, key);
    return Promise.resolve(successfulResponse());
  });
  assert.match(await new SubmissionClient(saved).submit(details), /^\/guides\//);
  assert.equal(requests, 1);
  assert.equal(saved.getItem("oauth-launchpad:pending-submission"), null);
});

test("submission reconnects after a lost response and refresh using the same key", async () => {
  const saved = storage();
  const keys: string[] = [];
  const fetcher: typeof fetch = async (_url, options) => {
    const body = JSON.parse(options!.body as string);
    assert.equal(body.provider, "Example");
    assert.equal(body.task, "read issues");
    keys.push(body.idempotencyKey);
    if (keys.length === 1) throw new TypeError("Lost response after reservation");
    return successfulResponse();
  };
  await assert.rejects(new SubmissionClient(saved, fetcher).submit(details), /same submission/);
  // Constructing a new client simulates the tab reloading before the retry.
  assert.match(await new SubmissionClient(saved, fetcher).submit(details), /^\/guides\//);
  assert.equal(keys[0], keys[1]);
  await new SubmissionClient(saved, fetcher).submit(details);
  assert.notEqual(keys[1], keys[2], "an explicit later submission is a new run");
});

test("server failures and malformed success responses retain the key; rejection resets it", async () => {
  const keys: string[] = [];
  const responses = [Response.json({ error: "Try again" }, { status: 503 }), new Response("Gateway error"), Response.json({ error: "Invalid request" }, { status: 400 }), successfulResponse()];
  const client = new SubmissionClient(storage(), async (_url, options) => {
    keys.push(JSON.parse(options!.body as string).idempotencyKey);
    return responses.shift()!;
  });
  for (let i = 0; i < 3; i++) await assert.rejects(client.submit(details));
  await client.submit(details);
  assert.equal(new Set(keys.slice(0, 3)).size, 1);
  assert.notEqual(keys[2], keys[3]);
});

test("changing the scenario creates a new key even after an interrupted request", async () => {
  const keys: string[] = [];
  const client = new SubmissionClient(storage(), async (_url, options) => {
    keys.push(JSON.parse(options!.body as string).idempotencyKey);
    throw new TypeError("Network unavailable");
  });
  await assert.rejects(client.submit(details));
  await assert.rejects(client.submit({ ...details, audience: "personal" }));
  assert.notEqual(keys[0], keys[1]);
});
