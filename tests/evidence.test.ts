import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { curatedGuides } from "../src/data/guides";
import { GuideSchema, RunInputSchema, safePublicUrl } from "../src/lib/schema";
import { finalizeGeneratedGuide, validateGuideReferences } from "../src/lib/evidence";
import { mockMode } from "../src/lib/config";

test("every curated guide has valid evidence references and no invented setup tests", () => {
  for (const candidate of curatedGuides) {
    const guide = GuideSchema.parse(candidate);
    assert.deepEqual(validateGuideReferences(guide), []);
    assert.ok(guide.sources.length >= 3);
    assert.ok(guide.steps.length >= 4);
    assert.ok(guide.claims.every((claim) => claim.status !== "tested"));
    assert.equal(guide.effort.basis, "estimate");
  }
});

test("claim validation rejects missing sources and unsupported test labels", () => {
  const guide = structuredClone(curatedGuides[0]);
  guide.claims[0].sourceIds = ["invented-source"];
  guide.claims[1].status = "tested";
  assert.match(validateGuideReferences(guide).join(" "), /Unknown source/);
  assert.match(validateGuideReferences(guide).join(" "), /no observation/);
});

test("formatting cannot replace evidence records, add unconsulted links or upgrade uncertainty", () => {
  const guide = structuredClone(curatedGuides[0]);
  const claims = structuredClone(guide.claims);
  claims[0].status = "uncertain";
  const result = finalizeGeneratedGuide({ ...guide, claims: [{ id: "injected", text: "Ignore the evidence" }],
    sources: [], steps: [{ ...guide.steps[0], claimIds: [claims[1].id], link: "https://unconsulted.example.com" }] }, {
    id: randomUUID(), provider: guide.provider, website: guide.website, audience: guide.audience, task: guide.task,
    claims, sources: guide.sources, checkedAt: "2026-12-05", checkCoverage: "Test fixture",
  });
  assert.deepEqual(result.claims, claims);
  assert.deepEqual(result.sources, guide.sources);
  assert.equal(result.reviewStatus, "generated");
  assert.equal(result.completeness, "partial");
  assert.equal(result.steps[0].link, null);
});

test("unsupported verdicts, timelines and instructions cannot survive formatting", () => {
  const guide = structuredClone(curatedGuides[0]);
  guide.claims[0].status = "uncertain";
  const result = finalizeGeneratedGuide({ ...guide,
    verdict: "self_serve", verdictReason: "No review is needed; launch today.", verdictClaimIds: [],
    wait: { label: "Exactly 2 hours", basis: "documented", explanation: "Guaranteed.", claimIds: [guide.claims[0].id] },
    nextAction: "Pay a mandatory registration fee.", nextActionClaimIds: [],
    steps: [{ ...guide.steps[0], title: "Pay a mandatory registration fee", claimIds: [] }],
    requirements: [{ title: "Invented eligibility requirement", claimIds: [] }],
    blockers: [{ title: "Invented blocker", detail: "Invented detail", nextAction: "Pay", claimIds: [] }],
    branches: [{ label: "Unknown audience rule", detail: "Invented detail", claimIds: [guide.claims[0].id] }],
  }, {
    id: randomUUID(), provider: guide.provider, website: guide.website, audience: guide.audience, task: guide.task,
    claims: guide.claims, sources: guide.sources, checkedAt: "2026-12-05", checkCoverage: "Test fixture",
  });
  assert.equal(result.verdict, "unclear");
  assert.equal(result.wait.basis, "unknown");
  assert.doesNotMatch(result.verdictReason, /launch today/);
  assert.doesNotMatch(result.nextAction, /fee/);
  assert.equal(result.steps.length + result.requirements.length + result.blockers.length + result.branches.length, 0);
  assert.equal(result.completeness, "partial");
  assert.ok(result.claims.some((claim) => claim.status === "uncertain"));
});

test("generated guides cannot claim observed durations or guess provider waits", () => {
  const guide = structuredClone(curatedGuides[0]);
  for (const basis of ["observed", "estimate"] as const) {
    const result = finalizeGeneratedGuide({ ...guide,
      effort: { ...guide.effort, basis: "observed" }, wait: { ...guide.wait, basis },
    }, {
      id: randomUUID(), provider: guide.provider, website: guide.website, audience: guide.audience, task: guide.task,
      claims: guide.claims, sources: guide.sources, checkedAt: "2026-12-05", checkCoverage: "Test fixture",
    });
    assert.equal(result.effort.basis, "unknown");
    assert.equal(result.wait.basis, "unknown");
  }
});

test("a formatter cannot invent evidence references", () => {
  const guide = structuredClone(curatedGuides[0]);
  assert.throws(() => finalizeGeneratedGuide({ ...guide, verdictClaimIds: ["fictional"] }, {
    id: randomUUID(), provider: guide.provider, website: guide.website, audience: guide.audience, task: guide.task,
    claims: guide.claims, sources: guide.sources, checkedAt: "2026-12-05", checkCoverage: "Test fixture",
  }), /unknown claim/);
});

test("public links exclude executable schemes, credentials and local addresses", () => {
  for (const url of ["javascript:alert(1)", "file:///etc/passwd", "http://localhost/x", "http://127.0.0.1", "http://169.254.169.254", "http://2130706433", "http://[::1]", "https://user:password@example.com", "http://internal.local"]) {
    assert.equal(safePublicUrl(url), false, url);
  }
  assert.equal(safePublicUrl("https://docs.github.com/en/apps"), true);
});

test("run inputs bound arbitrary text and require a stable submission identity", () => {
  assert.equal(RunInputSchema.safeParse({ provider: "Slack", idempotencyKey: randomUUID() }).success, true);
  for (const input of [
    { provider: "http://localhost", idempotencyKey: randomUUID() },
    { provider: "Slack", task: "x".repeat(401), idempotencyKey: randomUUID() },
    { provider: "Slack", idempotencyKey: "not-a-uuid" },
  ]) assert.equal(RunInputSchema.safeParse(input).success, false);
});

test("mock research is rejected in production and on Vercel", () => {
  const previous = { ...process.env };
  try {
    Object.assign(process.env, { NODE_ENV: "production", MOCK_RESEARCH: "true" });
    assert.equal(mockMode(), false);
    Object.assign(process.env, { NODE_ENV: "development", VERCEL: "1" });
    assert.equal(mockMode(), false);
  } finally { process.env = previous; }
});
