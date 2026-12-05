import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { zodTextFormat } from "openai/helpers/zod";
import type { Response } from "openai/resources/responses/responses";
import { DossierSchema, ChecksSchema, LayoutSchema, consultedUrls, executeResearch } from "../src/lib/research";
import { reserveRun, getRun, updateRun, publicRun } from "../src/lib/store";

test("all three Responses output schemas can be serialized by the installed SDK", () => {
  for (const schema of [DossierSchema, ChecksSchema, LayoutSchema]) {
    const format = zodTextFormat(schema, "fixture_schema");
    assert.equal(format.type, "json_schema");
    assert.equal(format.strict, true);
    assert.doesNotThrow(() => JSON.stringify(format));
  }
});

test("evidence URLs come from completed tool results, not model-provided plain text", () => {
  const response = { output: [
    { type: "web_search_call", status: "completed", action: { type: "search", sources: [{ type: "url", url: "https://docs.example.com/setup" }] } },
    { type: "web_search_call", status: "failed", action: { type: "open_page", url: "https://failed.example.com" } },
    { type: "web_search_call", status: "completed", action: { type: "open_page", url: "http://127.0.0.1" } },
    { type: "message", content: [{ type: "output_text", text: "https://invented.example.com", annotations: [] }] },
  ] } as unknown as Response;
  assert.deepEqual([...consultedUrls(response)], ["https://docs.example.com/setup"]);
  assert.deepEqual([...consultedUrls(response, true)], []);
  response.output.push({ type: "web_search_call", status: "completed", action: { type: "open_page", url: "https://docs.example.com/setup" } } as Response["output"][number]);
  assert.deepEqual([...consultedUrls(response, true)], ["https://docs.example.com/setup"]);
});

test("local fixture lifecycle persists, deduplicates and cannot overwrite terminal runs", async () => {
  const previous = { ...process.env };
  try {
    Object.assign(process.env, { NODE_ENV: "development", MOCK_RESEARCH: "true" });
    delete process.env.VERCEL;
    const input = { provider: "Example QA", task: "test", audience: "external" as const, idempotencyKey: randomUUID() };
    const { run } = await reserveRun(input, "test-only-ip");
    const duplicate = await reserveRun(input, "test-only-ip");
    assert.equal(duplicate.reused, true);
    assert.equal(duplicate.run.id, run.id);
    await executeResearch(run);
    const completed = await getRun(run.id);
    assert.equal(completed?.status, "complete");
    assert.equal(completed?.guide?.reviewStatus, "demo");
    assert.equal("ipHash" in publicRun(completed!), false);
    assert.equal("usage" in publicRun(completed!), false);
    await updateRun(run.id, { status: "failed" });
    assert.equal((await getRun(run.id))?.status, "complete");
    for (const [provider, expected] of [["Ambiguous QA", "needs_clarification"], ["Failure QA", "failed"]]) {
      const { run: other } = await reserveRun({ ...input, provider, idempotencyKey: randomUUID() }, "test-only-ip");
      await executeResearch(other);
      assert.equal((await getRun(other.id))?.status, expected);
    }
  } finally { process.env = previous; }
});
