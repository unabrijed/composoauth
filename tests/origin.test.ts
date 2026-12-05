import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { POST } from "../src/app/api/runs/route";

const previous = { generation: process.env.GENERATION_ENABLED, mock: process.env.MOCK_RESEARCH };
before(() => { process.env.GENERATION_ENABLED = "false"; process.env.MOCK_RESEARCH = "false"; });
after(() => {
  for (const [key, value] of [["GENERATION_ENABLED", previous.generation], ["MOCK_RESEARCH", previous.mock]]) {
    if (value === undefined) delete process.env[key!]; else process.env[key!] = value;
  }
});

async function submit(headers: Record<string, string>, url = "http://127.0.0.1:3000/api/runs") {
  // Generation is paused so accepted origins cannot reserve a run or spend API credits.
  return POST(new Request(url, { method: "POST", headers, body: "{}" }));
}

test("the real route accepts the browser host even when Next uses its listening address", async () => {
  for (const host of ["localhost:3000", "127.0.0.1:3000", "[::1]:3000"]) {
    const response = await submit({ host, origin: `http://${host}`, "sec-fetch-site": "same-origin" });
    assert.equal(response.status, 503, host);
    assert.match((await response.json()).error, /research is paused/);
  }
  const response = await submit({ host: "guides.example.com", origin: "https://guides.example.com" }, "https://internal.example/api/runs");
  assert.equal(response.status, 503);
});

test("the real route rejects other sites, ports and schemes, including forged forwarding headers", async () => {
  for (const origin of ["https://evil.example", "http://localhost:3001", "https://localhost:3000", "http://127.0.0.1:3000"]) {
    const response = await submit({ host: "localhost:3000", origin,
      "x-forwarded-host": new URL(origin).host, "x-forwarded-proto": new URL(origin).protocol.slice(0, -1) });
    assert.equal(response.status, 403, origin);
  }
});

test("the real route rejects opaque or malformed origins and malformed Host values", async () => {
  for (const origin of ["null", "http://localhost:3000/path", "http://localhost:3000,https://evil.example"]) {
    assert.equal((await submit({ host: "localhost:3000", origin })).status, 403, origin);
  }
  for (const host of ["", "user@127.0.0.1:3000", "127.0.0.1:3000/path", "127.0.0.1:3000?x=1", "127.0.0.1:3000#x", "127.0.0.1:3000,evil.example", "127.0.0.1:3000\\path"]) {
    assert.equal((await submit({ host, origin: "http://127.0.0.1:3000" })).status, 403, host);
  }
});

test("origin-less CLI requests work while browser cross-site metadata still rejects", async () => {
  assert.equal((await submit({ host: "localhost:3000" })).status, 503);
  assert.equal((await submit({ origin: "http://127.0.0.1:3000" })).status, 503);
  for (const site of ["cross-site", "same-site"]) {
    assert.equal((await submit({ host: "localhost:3000", "sec-fetch-site": site })).status, 403, site);
  }
});
