import { GuideV2Schema, type Decision, type Gate, type GuideV2 } from "./guide-schema";
import { scenarioFacts, type Scenario } from "./context";
import { audienceLabels, type Claim, type Source } from "./schema";
import { normalizeUrl, validateGuideReferences } from "./evidence";

export type ReviewTarget = { id: string; content: unknown; claimIds: string[] };
export function reviewTargets(decision: Decision): ReviewTarget[] {
  return [
    ...decision.gates.map((gate) => ({ id: `gate:${gate.id}`, content: gate, claimIds: gate.claimIds })),
    ...decision.steps.map((step) => ({ id: `step:${step.id}`, content: step, claimIds: step.claimIds })),
    { id: "verdict", content: { verdict: decision.verdict, reason: decision.verdictReason }, claimIds: decision.verdictClaimIds },
    { id: "effort", content: decision.effort, claimIds: decision.effort.claimIds },
    { id: "wait", content: decision.wait, claimIds: decision.wait.claimIds },
    { id: "nextAction", content: decision.nextAction, claimIds: decision.nextActionClaimIds },
    ...(decision.focusedAnswer ? [{ id: "focusedAnswer", content: decision.focusedAnswer.text, claimIds: decision.focusedAnswer.claimIds }] : []),
  ];
}
const unknownTime = (kind: "effort" | "wait") => ({ label: "Not established", basis: "unknown" as const,
  explanation: kind === "wait" ? "The applicable approval wait is not established. Resolve the open requirements before planning a launch date." : "Hands-on effort has not been established for this setup.", claimIds: [] as string[] });

// This renders reviewed decisions; no model can rewrite these instructions after the check.
export function finalizeDecision(input: { id: string; scenario: Scenario; draft: Decision; claims: Claim[]; sources: Source[];
  supported: Set<string>; reviewNotes: Map<string, string>; checkedCount: number; checkedAt: string; extraGaps?: string[] }): GuideV2 {
  const { scenario, claims, sources, supported, reviewNotes } = input;
  const draft = structuredClone(input.draft);
  const facts = new Map(scenarioFacts(scenario).map((fact) => [fact.id, fact]));
  const knownClaims = new Set(claims.filter((claim) => claim.status === "sourced" && claim.sourceIds.length).map((claim) => claim.id));
  const backed = (ids: string[]) => ids.length > 0 && ids.every((id) => knownClaims.has(id));
  const gaps = [...draft.unresolved, ...(input.extraGaps || [])];
  const focusedAnswer = scenario.researchFocus && draft.focusedAnswer && supported.has("focusedAnswer") && backed(draft.focusedAnswer.claimIds) ? draft.focusedAnswer : null;
  if (scenario.researchFocus && !focusedAnswer) gaps.push("The follow-up research question could not be answered with checked evidence.");
  const gateIds = new Set<string>();
  const consequentialClaims = new Set([...draft.verdictClaimIds, ...draft.wait.claimIds, ...draft.nextActionClaimIds]);
  const gates: Gate[] = draft.gates.filter((gate) => { if (gateIds.has(gate.id)) return false; gateIds.add(gate.id); return true; }).map((gate) => {
    gate.critical = gate.critical || gate.claimIds.some((id) => consequentialClaims.has(id));
    const answersKnown = gate.answerIds.every((id) => facts.get(id)?.known === true);
    const checked = supported.has(`gate:${gate.id}`) && backed(gate.claimIds);
    if (!checked || (gate.applicability !== "unknown" && !answersKnown)) {
      gate.applicability = "unknown";
      gate.reason = !answersKnown ? "An answer needed to establish this requirement is missing or not yet known." : "The provider rule and its application to this setup could not both be confirmed.";
      gate.resolution = "Open the supporting documentation and confirm the missing condition before treating this as a requirement or exemption.";
      if (reviewNotes.has(`gate:${gate.id}`)) gaps.push(`${gate.title}: ${reviewNotes.get(`gate:${gate.id}`)}`);
    }
    gate.claimIds = gate.claimIds.filter((id) => claims.some((claim) => claim.id === id));
    if (gate.applicability === "unknown") gaps.push(`${gate.title}: applicability is not established.`);
    return gate;
  });
  const gateMap = new Map(gates.map((gate) => [gate.id, gate]));
  const seenSteps = new Set<string>();
  const urls = new Set(sources.map((source) => normalizeUrl(source.url)));
  const steps = draft.steps.filter((step) => {
    if (seenSteps.has(step.id)) return false; seenSteps.add(step.id);
    return !step.gateIds.some((id) => gateMap.get(id)?.applicability === "not_required");
  });
  const earlier = new Map<string, typeof steps[number]>();
  for (const step of steps) {
    const verified = supported.has(`step:${step.id}`) && backed(step.claimIds) && step.gateIds.length > 0 && step.gateIds.every((id) => gateMap.has(id));
    const conditional = step.gateIds.some((id) => gateMap.get(id)?.applicability !== "required") || step.dependsOn.some((id) => earlier.get(id)?.state !== "ready");
    step.state = !verified ? "withheld" : conditional ? "conditional" : "ready";
    if (!verified) {
      gaps.push(`A proposed setup step (${step.id}) could not be checked against this scenario.`);
      step.title = "Resolve an unverified setup step";
      step.detail = "The proposed instruction was withheld. Confirm the related requirements and their sources before continuing.";
      step.link = null;
    }
    if (step.link && !urls.has(normalizeUrl(step.link))) step.link = null;
    step.claimIds = step.claimIds.filter((id) => claims.some((claim) => claim.id === id));
    earlier.set(step.id, step);
  }
  const criticalUnknown = gates.filter((gate) => gate.applicability === "unknown" && gate.critical);
  const verdictOkay = supported.has("verdict") && backed(draft.verdictClaimIds) && !criticalUnknown.length && gates.length > 0;
  const firstUnknown = criticalUnknown[0] || gates.find((gate) => gate.applicability === "unknown");
  const nextOkay = supported.has("nextAction") && backed(draft.nextActionClaimIds) && !firstUnknown;
  const effort = supported.has("effort") && backed(draft.effort.claimIds) && ["estimate", "documented"].includes(draft.effort.basis) ? draft.effort : unknownTime("effort");
  const wait = supported.has("wait") && backed(draft.wait.claimIds) && draft.wait.basis === "documented" && !criticalUnknown.length ? draft.wait : unknownTime("wait");
  if (!verdictOkay) gaps.push("A complete launch verdict could not be established from checked, applicable requirements.");
  const selected = scenarioFacts(scenario).filter((fact) => fact.known && fact.id !== "audience");
  const supportedTargets = reviewTargets(draft).filter((target) => supported.has(target.id));
  const supportedClaimIds = new Set(supportedTargets.flatMap((target) => target.claimIds));
  const finalizedClaims = claims.map((claim) => ({ ...claim, check: supportedClaimIds.has(claim.id) && claim.status === "sourced" ? "supported" as const : claim.check }));
  const guide = GuideV2Schema.parse({
    schemaVersion: 2, id: input.id, scenarioSnapshot: scenario, focusedAnswer, provider: scenario.profile.provider.name, website: scenario.profile.provider.website,
    audience: scenario.selection.audience, task: scenario.selection.task,
    summary: `Your OAuth app setup path for ${scenario.profile.provider.name}.`,
    scenario: `${audienceLabels[scenario.selection.audience]}. ${selected.map((fact) => `${fact.label}: ${fact.value}`).join(". ")}`.slice(0, 800),
    verdict: verdictOkay ? draft.verdict : "unclear",
    verdictReason: verdictOkay ? draft.verdictReason : criticalUnknown.length ? `Resolve ${criticalUnknown.map((gate) => gate.title).join(", ")} before relying on a launch plan.`.slice(0, 1000) : "The available evidence does not establish a complete approval path for this setup.",
    verdictClaimIds: verdictOkay ? draft.verdictClaimIds : [], effort, wait,
    nextAction: firstUnknown ? `Confirm whether “${firstUnknown.title}” applies to your setup. Review the unresolved requirement below before proceeding with its dependent steps.` : nextOkay ? draft.nextAction : "Review the provider's setup documentation and resolve the open questions before starting the next setup step.",
    nextActionClaimIds: firstUnknown ? firstUnknown.claimIds : nextOkay ? draft.nextActionClaimIds : [],
    gates, requirements: gates.filter((gate) => gate.applicability === "required").map((gate) => ({ title: gate.title, claimIds: gate.claimIds })),
    steps, blockers: [], branches: [], claims: finalizedClaims, sources,
    unresolved: [...new Set(gaps)].slice(0, 12), checkedAt: input.checkedAt, reviewStatus: "generated",
    checkCoverage: `${input.checkedCount} guidance items received an automated check; ${supportedTargets.length} had source support after reopening evidence and checking the selected scenario. No setup actions were tested and no person has reviewed this guide.`,
    completeness: !knownClaims.size ? "insufficient" : !verdictOkay || gaps.length || gates.some((gate) => gate.applicability === "unknown") || steps.some((step) => step.state !== "ready") || !steps.length ? "partial" : "complete",
  });
  const errors = validateGuideReferences(guide);
  if (errors.length) throw new Error(errors.join(" "));
  return guide;
}
