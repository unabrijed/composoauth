import { parseArgs } from "node:util";
import { randomUUID, createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { z } from "zod";
import { activeStatuses, AudienceSchema, RunStatusSchema } from "../src/lib/schema";
import { parseStoredGuide } from "../src/lib/guide-schema";
import { ProviderContextSchema, questionVisibility } from "../src/lib/context";
import { validateGuideReferences } from "../src/lib/evidence";

const help = `Usage:
  yarn smoke:live --url http://127.0.0.1:3000 --provider linear.app --confirm-domain linear.app --task "Read issues" --audience external
  yarn smoke:live --url https://your-deployment.example --resume RUN_UUID

Discovery, question preparation and research use the server's OpenAI credits and allowances.
--confirm-domain explicitly selects the discovered app. Follow-ups are answered Not sure in this smoke test.
Use --submission-key UUID to retry a submission whose response was lost.
Results are saved to ignored artifacts/ for manual source checking. No API keys are accepted as arguments.`;

async function main() {
  const { values } = parseArgs({ options: {
    url: { type: "string" }, provider: { type: "string" }, task: { type: "string", default: "" },
    audience: { type: "string", default: "external" }, resume: { type: "string" },
    "submission-key": { type: "string" }, "confirm-domain": { type: "string" }, help: { type: "boolean" },
  } });
  if (values.help || !values.url) { console.log(help); return; }
  const target = new URL(values.url);
  if (!["http:", "https:"].includes(target.protocol) || target.username || target.password || target.search || target.hash || target.pathname !== "/") {
    throw new Error("Use the deployment origin without credentials, a path, or a query string.");
  }
  const origin = target.origin;
  const audience = AudienceSchema.parse(values.audience);
  let id = values.resume ? z.string().uuid().parse(values.resume) : undefined;
  const started = Date.now();
  if (!id) {
    if (!values.provider) throw new Error("Provide --provider to start a live run, or --resume to inspect an existing run.");
    const key = z.string().uuid().parse(values["submission-key"] || randomUUID());
    console.log(`Starting the discovery → context → guide flow. Retry with --submission-key ${key} to reuse reservations.`);
    const preparationKey = (stage: string) => {
      const hex = createHash("sha256").update(`${key}:${stage}`).digest("hex");
      return `${hex.slice(0,8)}-${hex.slice(8,12)}-4${hex.slice(13,16)}-a${hex.slice(17,20)}-${hex.slice(20,32)}`;
    };
    async function prepare(endpoint: string, input: Record<string, string>) {
      const created = await fetch(`${origin}${endpoint}`, { method: "POST", headers: { "Content-Type": "application/json", Origin: origin }, body: JSON.stringify(input), signal: AbortSignal.timeout(15_000) });
      if (!created.ok) throw new Error(`Preparation returned HTTP ${created.status}. Check migration, limits and server configuration.`);
      let job = await created.json(); const stop = Date.now() + 100_000;
      console.log(`Preparation ${endpoint}: ${job.id}`);
      while (["queued", "running"].includes(job.status) && Date.now() < stop) {
        await delay(1500);
        const response = await fetch(`${origin}${endpoint}/${z.string().uuid().parse(job.id)}`, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
        if (!response.ok) throw new Error(`Preparation status returned HTTP ${response.status}. Reuse the submission key to reconnect.`);
        job = await response.json();
      }
      if (!["complete", "partial"].includes(job.status) || !job.result) throw new Error("Preparation did not finish. Reuse the submission key or inspect the app.");
      return job;
    }
    const discovery = await prepare("/api/discoveries", { query: values.provider, idempotencyKey: preparationKey("discovery") });
    const candidates = z.array(z.object({ id: z.string(), name: z.string(), website: z.string().url() })).parse(discovery.result.candidates);
    console.log(`Candidates: ${candidates.map((candidate) => `${candidate.name} (${new URL(candidate.website).hostname})`).join(", ") || "none"}`);
    const candidate = candidates.find((candidate) => new URL(candidate.website).hostname === values["confirm-domain"]);
    if (!candidate) throw new Error("No confirmed match. Rerun with the same submission key and --confirm-domain set to the intended candidate's exact hostname.");
    const context = await prepare("/api/provider-contexts", { discoveryId: discovery.id, candidateId: candidate.id, idempotencyKey: preparationKey(`context:${candidate.id}`) });
    const profile = ProviderContextSchema.parse(context.result);
    const actions: string[] = [];
    const answers = profile.questions.filter((question) => questionVisibility(question, { actions, audience }) === "show").map((question) => ({ questionId: question.id, optionId: "unsure" }));
    console.log(`Confirmed ${profile.provider.name}. ${answers.length} follow-up answers explicitly set to Not sure for this smoke test.`);
    let response: Response;
    try {
      response = await fetch(`${origin}/api/runs`, { method: "POST", redirect: "error", signal: AbortSignal.timeout(15_000),
        headers: { "Content-Type": "application/json", Origin: origin },
        body: JSON.stringify({ contextId: context.id, actions, task: values.task || "Explore the OAuth setup requirements", audience, answers, idempotencyKey: key }) });
    } catch { throw new Error("Submission response unavailable. Keep the printed submission key when retrying; a run may already exist."); }
    if (response.status !== 202) throw new Error(`Submission returned HTTP ${response.status}. Check service configuration, rate limits and deployment access.`);
    const accepted = await response.json();
    id = z.string().uuid().parse(accepted.id);
  }
  const guideUrl = `${origin}/guides/${id}`;
  console.log(`Guide: ${guideUrl}`);
  console.log(`Resume without another submission: yarn smoke:live --url ${origin} --resume ${id}`);
  let lastStatus = "";
  const stopAt = Date.now() + 270_000;
  while (Date.now() < stopAt) {
    let response: Response;
    try { response = await fetch(`${origin}/api/runs/${id}`, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10_000) }); }
    catch { await delay(3000); continue; }
    if (response.status >= 500) { await delay(3000); continue; }
    if (!response.ok) throw new Error(`Status lookup returned HTTP ${response.status}. Check the run ID and deployment access.`);
    const run = await response.json();
    if (run.id !== id) throw new Error("Status response did not match the requested run.");
    const status = RunStatusSchema.parse(run.status);
    if (status !== lastStatus) { console.log(`Status: ${status}`); lastStatus = status; }
    if (activeStatuses.includes(status)) { await delay(2000); continue; }
    if (!run.guide) throw new Error(`Research ended with ${status}. Open the saved link to inspect the result; no successful guide is claimed.`);
    const guide = parseStoredGuide(run.guide);
    const errors = validateGuideReferences(guide);
    if (errors.length) throw new Error("The saved guide has invalid evidence references.");
    if (guide.reviewStatus !== "generated") throw new Error("This result is a fixture or curated example, not live generation.");
    const reopened = await fetch(`${origin}/api/runs/${id}`, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10_000) });
    if (!reopened.ok || JSON.stringify((await reopened.json()).guide) !== JSON.stringify(run.guide)) throw new Error("A fresh request could not recover the same saved guide.");
    const page = await fetch(guideUrl, { redirect: "error", signal: AbortSignal.timeout(15_000) });
    if (!page.ok || !(await page.text()).includes(id)) throw new Error("The shared guide page could not be opened without a session.");
    const criticalIds = [...new Set([...guide.verdictClaimIds, ...guide.wait.claimIds, ...guide.nextActionClaimIds, ...guide.claims.map((claim) => claim.id)])].slice(0, 5);
    const report = { checkedAt: new Date().toISOString(), guideUrl, status, elapsedSeconds: Math.round((Date.now() - started) / 1000),
      provider: guide.provider, audience: guide.audience, task: guide.task, claims: guide.claims.length, sources: guide.sources.length,
      persistenceCheck: "Same saved guide recovered by a separate request", sharePageCheck: "HTTP page opened without a session",
      checkCoverage: guide.checkCoverage, manualReview: "Pending; automated checks do not establish factual accuracy.",
      sample: criticalIds.map((claimId) => { const claim = guide.claims.find((item) => item.id === claimId)!;
        return { ...claim, sources: guide.sources.filter((source) => claim.sourceIds.includes(source.id)), manualOutcome: "Not reviewed" }; }),
    };
    await mkdir("artifacts", { recursive: true });
    const filename = `artifacts/live-smoke-${id}.json`;
    await writeFile(filename, JSON.stringify(report, null, 2) + "\n");
    console.log(`Saved ${filename}. Check its source sample manually before claiming the guide is accurate.`);
    if (status === "insufficient") throw new Error("The pipeline returned insufficient evidence. This is not a passing actionable-guide demo.");
    console.log(`Live pipeline, persistence and share-page checks passed (${status}). Browser interaction and factual review remain separate checks.`);
    return;
  }
  throw new Error("Polling ended without a terminal result. Use the saved link or --resume; do not submit another paid run just to check status.");
}

main().catch((error: unknown) => {
  // Only our explicit operational messages are printed; schema/SDK/network details stay private.
  const safe = error instanceof Error && error.constructor === Error;
  console.error(safe ? error.message : "The smoke check could not finish. Check the arguments, deployment access and configured services.");
  process.exitCode = 1;
});
