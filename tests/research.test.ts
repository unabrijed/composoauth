import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import OpenAI from "openai";
import { DossierSchema, ChecksSchema, LayoutSchema, researchProvider } from "../src/lib/research";
import { GuideSchema, type Run } from "../src/lib/schema";
import { validateGuideReferences } from "../src/lib/evidence";

const setupUrl = "https://docs.example.com/oauth/setup";
const adminUrl = "https://docs.example.com/oauth/admin";
const dossier = DossierSchema.parse({
  identity: "resolved", provider: "Example Provider", website: "https://example.com", summary: "Synthetic research fixture.", candidates: [],
  sources: [{ url: setupUrl, title: "Setup", publisher: "Example", kind: "official" }, { url: adminUrl, title: "Admin access", publisher: "Example", kind: "official" }],
  claims: [
    { id: "c1", text: "Register an OAuth app in developer settings.", conditions: "An authorized account is required.", sourceUrls: [setupUrl], critical: true },
    { id: "c2", text: "Organization access may require customer-admin approval.", conditions: "Restricted organizations.", sourceUrls: [adminUrl], critical: false },
  ], unresolved: [],
});
const checks = ChecksSchema.parse({ checks: [{ claimId: "c1", result: "supported", correctedText: null, conditions: "An authorized account is required.", explanation: "The supplied setup source describes registration.", sourceUrls: [setupUrl] }] });
const layout = LayoutSchema.parse({
  summary: "Synthetic fixture", scenario: "External customers", verdict: "self_serve", verdictReason: "Start with registration.", verdictClaimIds: ["c1"],
  effort: { label: "30–60 minutes", basis: "estimate", explanation: "Editorial estimate for initial configuration only.", claimIds: ["c1"] },
  wait: { label: "Unknown", basis: "unknown", explanation: "Not measured.", claimIds: [] },
  nextAction: "Open developer settings and register the app.", nextActionClaimIds: ["c1"],
  requirements: [{ title: "An authorized account", claimIds: ["c1"] }],
  steps: [{ id: "register", title: "Register the app", detail: "Open developer settings and register the OAuth app.", owner: "developer", link: setupUrl, claimIds: ["c1"] }],
  blockers: [], branches: [], unresolved: [], completeness: "complete",
});

function apiResult(value: unknown, urls: string[] = [], searchOnly = false) {
  const output = urls.map((url, i) => ({ id: `search_${i}`, type: "web_search_call", status: "completed",
    action: searchOnly ? { type: "search", query: "fixture", sources: [{ type: "url", url }] } : { type: "open_page", url } }));
  return Response.json({ id: "resp_fixture", object: "response", created_at: 1, model: "test-transport", status: "completed", error: null,
    output: [...output, { id: "msg_fixture", type: "message", role: "assistant", status: "completed", content: [{ type: "output_text", text: JSON.stringify(value), annotations: [] }] }],
    usage: { input_tokens: 10, output_tokens: 10, total_tokens: 20 },
  });
}

async function runPipeline(responses: Response[], options: { expired?: boolean } = {}) {
  const requests: Record<string, unknown>[] = [];
  const run: Run = { id: randomUUID(), input: { provider: "Example Provider", task: "Read issues", audience: "external", idempotencyKey: randomUUID() },
    status: "queued", stageMessage: "Queued", createdAt: new Date().toISOString(), deadlineAt: new Date(Date.now() + (options.expired ? -1000 : 240_000)).toISOString(),
    guide: null, candidates: [], error: null, discoveredSources: [], usage: {} };
  const transitions: string[] = [];
  const client = new OpenAI({ apiKey: "synthetic-test-key", maxRetries: 0, fetch: async (_url, init) => {
    requests.push(JSON.parse(init!.body as string));
    const response = responses.shift();
    if (!response) throw new Error("Unexpected extra API request");
    return response;
  } });
  await researchProvider(run, { client, saveRun: async (id, patch) => {
    assert.equal(id, run.id);
    if (patch.status) transitions.push(patch.status);
    Object.assign(run, structuredClone(patch));
  } });
  return { run, requests, transitions };
}

test("real research orchestration sends bounded SDK calls and saves an unfamiliar guide", async () => {
  const { run, requests, transitions } = await runPipeline([apiResult(dossier, [setupUrl, adminUrl]), apiResult(checks, [setupUrl]), apiResult(layout)]);
  assert.deepEqual(transitions, ["researching", "checking", "formatting", "complete"]);
  assert.equal(requests.length, 3);
  assert.equal(requests[0].max_tool_calls, 8);
  assert.equal(requests[1].max_tool_calls, 5);
  assert.equal(requests[2].tools, undefined);
  assert.ok(requests.every((request) => request.store === false));
  assert.equal(GuideSchema.safeParse(run.guide).success, true);
  assert.deepEqual(validateGuideReferences(run.guide!), []);
  assert.equal(run.guide?.provider, "Example Provider");
  assert.equal(run.guide?.reviewStatus, "generated");
  assert.equal(run.guide?.claims[0].check, "supported");
  assert.equal(run.guide?.claims[1].check, "not_checked");
  assert.equal(run.guide?.steps[0].link, setupUrl);
});

test("a search-only checker cannot certify the source or preserve its setup instruction", async () => {
  const { run } = await runPipeline([apiResult(dossier, [setupUrl, adminUrl]), apiResult(checks, [setupUrl], true), apiResult(layout)]);
  assert.equal(run.status, "partial");
  assert.equal(run.guide?.claims[0].check, "unconfirmed");
  assert.equal(run.guide?.verdict, "unclear");
  assert.equal(run.guide?.steps.length, 0);
  assert.match(run.guide!.checkCoverage, /0 were supported/);
});

test("invented research sources are removed even if the checker repeats their URLs", async () => {
  const { run } = await runPipeline([apiResult(dossier, [adminUrl]), apiResult(checks, [setupUrl]), apiResult(layout)]);
  assert.equal(run.guide?.sources.length, 1);
  assert.equal(run.guide?.claims[0].status, "uncertain");
  assert.equal(run.guide?.steps.length, 0);
});

test("checker outage downgrades critical claims and keeps remaining evidence", async () => {
  const { run } = await runPipeline([apiResult(dossier, [setupUrl, adminUrl]), Response.json({ error: { message: "Synthetic outage", type: "server_error" } }, { status: 503 }), apiResult(layout)]);
  assert.equal(run.status, "partial");
  assert.equal(run.guide?.claims[0].status, "uncertain");
  assert.equal(run.guide?.claims[1].status, "sourced");
  assert.match(run.guide!.unresolved.join(" "), /source recheck did not finish/);
});

test("the formatter cannot drop unresolved findings collected during research", async () => {
  const { run } = await runPipeline([apiResult({ ...dossier, unresolved: ["Partner eligibility was not established."] }, [setupUrl, adminUrl]), apiResult(checks, [setupUrl]), apiResult(layout)]);
  assert.equal(run.status, "partial");
  assert.ok(run.guide!.unresolved.includes("Partner eligibility was not established."));
});

test("formatter failure preserves research as a partial guide", async () => {
  const { run } = await runPipeline([apiResult(dossier, [setupUrl, adminUrl]), apiResult(checks, [setupUrl]), apiResult({ invalid: "layout" })]);
  assert.equal(run.status, "partial");
  assert.equal(run.guide?.claims.length, 2);
  assert.equal(run.guide?.steps.length, 0);
  assert.match(run.guide!.unresolved.join(" "), /full checklist/);
});

test("ambiguous or unknown providers stop after discovery without fabricating a guide", async () => {
  for (const identity of ["ambiguous", "unknown"] as const) {
    const { run, requests } = await runPipeline([apiResult({ ...dossier, identity, candidates: identity === "ambiguous" ? [{ name: "Example", website: "https://example.com", description: "Synthetic candidate" }] : [] }, [setupUrl])]);
    assert.equal(run.status, identity === "ambiguous" ? "needs_clarification" : "insufficient");
    assert.equal(run.guide, null);
    assert.equal(requests.length, 1);
  }
});

test("empty evidence stays insufficient even when formatting proposes a confident verdict", async () => {
  const { run } = await runPipeline([apiResult({ ...dossier, claims: [], sources: [] }), apiResult({ ...layout, verdictClaimIds: [], nextActionClaimIds: [], requirements: [], steps: [], effort: { ...layout.effort, claimIds: [] } })]);
  assert.equal(run.status, "insufficient");
  assert.equal(run.guide?.verdict, "unclear");
  assert.equal(run.guide?.sources.length, 0);
});

test("expired runs send no API requests and upstream errors do not expose response bodies", async (t) => {
  const logs: unknown[][] = [];
  t.mock.method(console, "error", (...args: unknown[]) => { logs.push(args); });
  const expired = await runPipeline([], { expired: true });
  assert.equal(expired.requests.length, 0);
  const failed = await runPipeline([Response.json({ error: { message: "DO_NOT_EXPOSE_SYNTHETIC_SECRET", type: "server_error" } }, { status: 429 })]);
  assert.equal(failed.run.status, "failed");
  assert.equal(failed.run.guide, null);
  assert.doesNotMatch(JSON.stringify([logs, failed.run]), /DO_NOT_EXPOSE/);
});

test("OpenAI quota errors explain the billing action without retrying or exposing the response", async (t) => {
  const logs: unknown[][] = [];
  t.mock.method(console, "error", (...args: unknown[]) => { logs.push(args); });
  for (const error of [
    { code: "insufficient_quota", type: "insufficient_quota" },
    { code: null, type: "insufficient_quota" },
  ]) {
    const { run, requests } = await runPipeline([Response.json({ error: {
      ...error, message: "DO_NOT_EXPOSE_SYNTHETIC_SECRET", param: "DO_NOT_EXPOSE_PRIVATE_FIELD",
    } }, { status: 429 })]);
    assert.equal(run.status, "failed");
    assert.equal(run.guide, null);
    assert.equal(requests.length, 1);
    assert.match(run.error!, /quota/);
    assert.match(run.error!, /billing/);
    assert.deepEqual(run.usage.failure, { stage: "researching", category: "openai_quota", httpStatus: 429, code: "insufficient_quota" });
    assert.doesNotMatch(JSON.stringify([logs, run]), /DO_NOT_EXPOSE/);
  }
  assert.match(logs.map((args) => args.join(" ")).join("\n"), /insufficient_quota/);
});

test("temporary and unclassified 429 errors do not claim the account has no credits", async (t) => {
  const logs: unknown[][] = [];
  t.mock.method(console, "error", (...args: unknown[]) => { logs.push(args); });
  const limited = await runPipeline([Response.json({ error: { code: "rate_limit_exceeded", message: "DO_NOT_EXPOSE_RATE_DETAILS" } }, { status: 429 })]);
  assert.match(limited.run.error!, /rate limit/);
  assert.match(limited.run.error!, /Wait/);
  assert.doesNotMatch(limited.run.error!, /billing|insufficient quota/);
  assert.equal(limited.requests.length, 1);

  const unknown = await runPipeline([Response.json({ error: { code: "DO_NOT_EXPOSE_UNKNOWN_CODE", type: "DO_NOT_EXPOSE_UNKNOWN_TYPE", message: "DO_NOT_EXPOSE_BODY" } }, { status: 429 })]);
  assert.match(unknown.run.error!, /HTTP 429/);
  assert.match(unknown.run.error!, /rate limit or unavailable API quota/);
  assert.deepEqual(unknown.run.usage.failure, { stage: "researching", category: "openai_429", httpStatus: 429, code: null });
  assert.equal(unknown.requests.length, 1);
  assert.doesNotMatch(JSON.stringify([logs, limited.run, unknown.run]), /DO_NOT_EXPOSE/);
});

test("specific OpenAI credit and spending-limit codes take priority over the quota type", async (t) => {
  t.mock.method(console, "error", () => undefined);
  for (const [code, message] of [
    ["credit_balance_exhausted", /credit balance is exhausted/],
    ["organization_spend_limit_exceeded", /organization spending limit/],
    ["project_spend_limit_exceeded", /project spending limit/],
    ["api_key_spend_limit_exceeded", /API key spending limit/],
    ["organization_usage_limit_exceeded", /organization usage limit/],
  ] as const) {
    const { run, requests } = await runPipeline([Response.json({ error: { code, type: "insufficient_quota", message: "Private account details" } }, { status: 429 })]);
    assert.match(run.error!, message);
    assert.deepEqual(run.usage.failure, { stage: "researching", category: "openai_quota", httpStatus: 429, code });
    assert.equal(requests.length, 1);
    assert.equal(run.guide, null);
  }
});
