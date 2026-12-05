import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { fixtureContext, executePreparation, DiscoverySchema } from "../src/lib/preparation";
import { basicContext, freezeScenario, questionVisibility, validateProfile, runInputForScenario } from "../src/lib/context";
import { fixtureDecision, researchScenario, ScenarioResearchSchema, DecisionChecksSchema } from "../src/lib/research-v2";
import { finalizeDecision, reviewTargets } from "../src/lib/guide-decisions";
import { GuideV2Schema, isGuideV2, parseStoredGuide } from "../src/lib/guide-schema";
import { GuideSchema, type Run, type Claim, type Source } from "../src/lib/schema";
import { agentBrief } from "../src/lib/agent-brief";
import { curatedGuides } from "../src/data/guides";
import { isPublicAddress, publicDestination, parseSiteMetadata, isRasterImage } from "../src/lib/site-metadata";
import type { Preparation } from "../src/lib/preparation-store";

const provider = { id: "example", name: "Example", website: "https://example.com", identityUrl: "https://example.com", description: "Synthetic test provider", icon: null };
const profile = fixtureContext(provider);
const scenario = () => freezeScenario(randomUUID(), structuredClone(profile), { actions: ["read"], task: "Summarize records", audience: "external", answers: [{ questionId: "distribution", optionId: "private" }] });
const source: Source = { id: "fixture", title: "Synthetic rule", url: "https://example.com", publisher: "Example", kind: "official", checkedAt: "2026-12-05" };
const claim: Claim = { id: "fixture", text: "Public listing requires review; private use does not.", conditions: "Synthetic rule only", status: "sourced", check: "not_checked", sourceIds: ["fixture"], observation: null };
function decisionFixture() { const context = scenario(); return { id: randomUUID(), scenario: context, draft: fixtureDecision(context), claims: [claim], sources: [source], supported: new Set(reviewTargets(fixtureDecision(context)).map((target) => target.id)), reviewNotes: new Map<string, string>(), checkedCount: 8, checkedAt: source.checkedAt }; }

test("confirmed contexts reject tampered actions, stale answers and unanswered visible questions", () => {
  const context = scenario();
  for (const selection of [
    { ...context.selection, actions: ["invented"] },
    { ...context.selection, audience: "personal" as const },
    { ...context.selection, answers: [] },
    { ...context.selection, answers: [{ questionId: "distribution", optionId: "invented" }] },
  ]) assert.throws(() => freezeScenario(context.contextId, profile, selection));
  const unknown = freezeScenario(context.contextId, profile, { ...context.selection, audience: "unsure", answers: [] });
  assert.equal(unknown.selection.audience, "unsure");
});

test("questions depend only on validated core choices, preserve unknown, and cap invalid dependencies", () => {
  const question = profile.questions[0];
  assert.equal(questionVisibility(question, { actions: [], audience: "unsure" }), "unknown");
  assert.equal(questionVisibility(question, { actions: [], audience: "personal" }), "hide");
  assert.equal(questionVisibility(question, { actions: [], audience: "external" }), "show");
  const invalid = structuredClone(profile); invalid.questions[0].when = [{ field: "actions", values: ["nonexistent"] }];
  assert.equal(validateProfile(invalid).questions.length, 0);
});

test("changed scenario creates different frozen input, with stable action and answer ordering", () => {
  const current = scenario();
  const first = freezeScenario(current.contextId, profile, { ...current.selection, actions: ["write", "read", "read"] });
  const same = freezeScenario(current.contextId, profile, { ...current.selection, actions: ["read", "write"] });
  assert.deepEqual(runInputForScenario(first, "key"), runInputForScenario(same, "key"));
  const changed = freezeScenario(current.contextId, profile, { ...same.selection, audience: "personal", answers: [] });
  assert.notDeepEqual(runInputForScenario(first, "key"), runInputForScenario(changed, "key"));
  assert.equal(first.selection.task, "Summarize records");
});

test("unknown answers cannot become an exemption even when the model calls it supported", () => {
  const fixture = decisionFixture();
  fixture.scenario.selection.audience = "unsure";
  const result = finalizeDecision(fixture);
  assert.equal(result.gates.find((gate) => gate.id === "listing")?.applicability, "unknown");
  assert.equal(result.verdict, "unclear");
  assert.equal(result.wait.basis, "unknown");
});

test("irrelevant valid citations do not preserve a requirement rejected by applicability checking", () => {
  const fixture = decisionFixture();
  fixture.draft.gates[1].applicability = "required";
  fixture.supported.delete("gate:listing");
  fixture.reviewNotes.set("gate:listing", "The user selected private use; the rule describes public listing.");
  const result = finalizeDecision(fixture);
  assert.equal(result.gates[1].applicability, "unknown");
  assert.ok(result.unresolved.some((gap) => gap.includes("private use")));
  assert.equal(result.verdict, "unclear");
});

test("unchecked wording is withheld and unknown prerequisites keep downstream steps conditional", () => {
  const fixture = decisionFixture();
  fixture.draft.steps.push({ ...fixture.draft.steps[0], id: "authorize", title: "Authorize", dependsOn: ["register"] });
  fixture.supported.add("step:authorize"); fixture.supported.delete("step:register");
  fixture.draft.steps[0].detail = "Pay a fabricated mandatory fee.";
  const result = finalizeDecision(fixture);
  assert.equal(result.steps[0].state, "withheld");
  assert.equal(result.steps[1].state, "conditional");
  assert.doesNotMatch(result.steps[0].detail, /fee/);
  assert.equal(result.completeness, "partial");
});

test("agent brief preserves uncertainty and old guides do not acquire invented reasons", () => {
  const fixture = decisionFixture(); fixture.supported.clear();
  const guide = finalizeDecision(fixture);
  assert.match(agentBrief(guide, "https://launchpad.example/guides/id"), /"applicability": "unknown"/);
  assert.match(agentBrief(guide, "https://launchpad.example/guides/id"), /"state": "withheld"/);
  const legacy = GuideSchema.parse(curatedGuides[0]);
  assert.equal(isGuideV2(parseStoredGuide(legacy)), false);
  assert.match(agentBrief(legacy, "https://launchpad.example/guides/id"), /Not recorded in this older guide/);
  for (const example of curatedGuides) assert.equal(GuideV2Schema.safeParse(example).success, true);
});

test("metadata pins public destinations and rejects private, mapped and special addresses", async () => {
  for (const ip of ["127.0.0.1", "10.1.2.3", "169.254.169.254", "100.64.1.2", "0.0.0.0", "192.168.0.1", "::1", "fc00::1", "::ffff:8.8.8.8", "64:ff9b::808:808", "2001:db8::1", "2002:a00:1::"]) assert.equal(isPublicAddress(ip), false, ip);
  assert.equal(isPublicAddress("8.8.8.8"), true);
  assert.equal(isPublicAddress("2606:4700:4700::1111"), true);
  await assert.rejects(publicDestination("https://public.example", async () => [{ address: "127.0.0.1", family: 4 }]), /not public/);
  await assert.rejects(publicDestination("https://public.example:8080", async () => [{ address: "8.8.8.8", family: 4 }]), /port/);
  const parsed = parseSiteMetadata('<title>Example &amp; App</title><meta name="description" content="Helpful description"><link rel="icon" href="/icon.png"><script>throw new Error("never run")</script>', "https://example.com");
  assert.equal(parsed.title, "Example & App"); assert.equal(parsed.icons[0], "https://example.com/icon.png");
  assert.equal(isRasterImage(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>')), false);
  assert.equal(isRasterImage(Buffer.from('<html>Not an image</html>')), false);
  assert.equal(isRasterImage(Buffer.from([137,80,78,71,13,10,26,10])), true);
});

function apiResult(value: unknown, urls: string[] = [], searchOnly = false) {
  return Response.json({ id: "resp_fixture", object: "response", status: "completed", created_at: 1, model: "test", error: null,
    output: [...urls.map((url, i) => ({ id: `web${i}`, type: "web_search_call", status: "completed", action: searchOnly ? { type: "search", query: "test", sources: [{ type: "url", url }] } : { type: "open_page", url } })),
      { type: "message", id: "message", role: "assistant", status: "completed", content: [{ type: "output_text", text: JSON.stringify(value), annotations: [] }] }],
    usage: { input_tokens: 10, output_tokens: 10, total_tokens: 20 } });
}
function clientFor(responses: Response[], requests: Record<string, unknown>[] = []) {
  return new OpenAI({ apiKey: "synthetic", maxRetries: 0, fetch: async (_url, init) => { requests.push(JSON.parse(init!.body as string)); const response = responses.shift(); if (!response) throw new Error("Extra call"); return response; } });
}
function job(): Preparation {
  return { id: randomUUID(), kind: "context", input: { provider }, status: "queued", result: null, error: null, usage: {}, fallback: basicContext(provider, "Fallback"), createdAt: new Date().toISOString(), deadlineAt: new Date(Date.now() + 60_000).toISOString() };
}
test("preflight failure persists a usable basic context without claiming unsupported actions", async (t) => {
  t.mock.method(console, "error", () => undefined);
  const preparation = job();
  await executePreparation(preparation, { fixture: false, client: clientFor([Response.json({ error: { message: "private", type: "server_error" } }, { status: 503 })]), save: async (_id, patch) => { Object.assign(preparation, patch); } });
  assert.equal(preparation.status, "partial");
  assert.ok(preparation.result && "provider" in preparation.result);
  if (!preparation.result || !("provider" in preparation.result)) throw new Error("Missing context");
  const context = freezeScenario(preparation.id, preparation.result, { actions: [], task: "Explore reading records", audience: "unsure", answers: [] });
  assert.equal(context.profile.provider.website, provider.website);
  assert.deepEqual(context.profile.actions, []);
});

test("new research checks final guidance with exactly two model calls and no post-check rewrite", async () => {
  const context = scenario(); const decision = fixtureDecision(context);
  const dossier = { identity: "resolved", provider: provider.name, website: provider.website, summary: "Synthetic", candidates: [], sources: [{ url: source.url, title: source.title, publisher: source.publisher, kind: "official" }], claims: [{ id: claim.id, text: claim.text, conditions: claim.conditions, sourceUrls: [source.url], critical: true }], unresolved: [], decision };
  for (const searchOnly of [false, true]) {
    const requests: Record<string, unknown>[] = [];
    const run: Run = { id: randomUUID(), input: runInputForScenario(context, randomUUID()), status: "queued", stageMessage: "Queued", createdAt: new Date().toISOString(), deadlineAt: new Date(Date.now() + 240_000).toISOString(), guide: null, candidates: [], error: null, discoveredSources: [], usage: {} };
    const checks = { checks: reviewTargets(decision).map((target) => ({ targetId: target.id, result: "supported", explanation: "Synthetic supporting check", sourceUrls: [source.url] })) };
    await researchScenario(run, { client: clientFor([apiResult(dossier, [source.url]), apiResult(checks, [source.url], searchOnly)], requests), saveRun: async (_id, patch) => { Object.assign(run, patch); } });
    assert.equal(requests.length, 2);
    assert.ok(run.guide && isGuideV2(run.guide));
    assert.equal(run.guide!.steps[0].detail, searchOnly ? "The proposed instruction was withheld. Confirm the related requirements and their sources before continuing." : decision.steps[0].detail);
    assert.equal(run.guide!.verdict, searchOnly ? "unclear" : decision.verdict);
  }
});

test("all new model schemas serialize through the installed OpenAI SDK", () => {
  for (const schema of [ScenarioResearchSchema, DecisionChecksSchema, DiscoverySchema]) assert.ok(zodTextFormat(schema, "test_schema").schema);
});
