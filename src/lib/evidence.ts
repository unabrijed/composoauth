import { audienceLabels, GuideSchema, safePublicUrl, type Claim, type Guide, type Source } from "./schema";

export function normalizeUrl(value: string) {
  try { const url = new URL(value); url.hash = ""; return url.toString().replace(/\/$/, ""); }
  catch { return ""; }
}

export function validateGuideReferences(guide: Guide): string[] {
  const errors: string[] = [];
  const sources = new Set(guide.sources.map((source) => source.id));
  const claims = new Set(guide.claims.map((claim) => claim.id));
  if (sources.size !== guide.sources.length || claims.size !== guide.claims.length) errors.push("Duplicate evidence IDs.");
  for (const claim of guide.claims) {
    if (claim.sourceIds.some((id) => !sources.has(id))) errors.push(`Unknown source on ${claim.id}.`);
    if (claim.status === "sourced" && !claim.sourceIds.length) errors.push(`Sourced claim ${claim.id} has no source.`);
    if (claim.status === "tested" && !claim.observation) errors.push(`Tested claim ${claim.id} has no observation.`);
    if (guide.reviewStatus !== "manual" && claim.status === "tested") errors.push("Generated guides cannot assert tested evidence.");
  }
  const references = [guide.verdictClaimIds, guide.nextActionClaimIds, guide.effort.claimIds, guide.wait.claimIds,
    ...guide.requirements.map((item) => item.claimIds), ...guide.steps.map((item) => item.claimIds),
    ...guide.blockers.map((item) => item.claimIds), ...guide.branches.map((item) => item.claimIds)];
  if ("focusedAnswer" in guide && guide.focusedAnswer) references.push((guide.focusedAnswer as { claimIds: string[] }).claimIds);
  if (references.flat().some((id) => !claims.has(id))) errors.push("A guide section references an unknown claim.");
  for (const time of [guide.effort, guide.wait]) {
    if (["documented", "observed"].includes(time.basis) && !time.claimIds.length) errors.push("A documented time needs evidence.");
  }
  return errors;
}

export function finalizeGeneratedGuide(layout: unknown, input: {
  id: string; provider: string; website: string; audience: Guide["audience"]; task: string;
  claims: Claim[]; sources: Source[]; checkedAt: string; checkCoverage: string; unresolved?: string[];
}): Guide {
  const { unresolved: researchGaps = [], ...evidence } = input;
  const guide = GuideSchema.parse({
    ...(layout as object), ...evidence, reviewStatus: "generated",
  });
  guide.unresolved = [...new Set([...researchGaps, ...guide.unresolved])].slice(0, 12);
  // Model formatting never controls evidence records or their statuses.
  guide.claims = input.claims;
  guide.sources = input.sources;
  // These fields have no claim references, so they describe the request, not provider facts.
  guide.summary = `OAuth setup research for ${input.provider}. Review the evidence and open questions before following the setup checklist.`;
  guide.scenario = `${audienceLabels[input.audience]}. Intended actions: ${input.task || "Not specified; check scope-dependent branches before choosing permissions."}`;
  // Reject fabricated IDs before filtering unsupported sections out of the layout.
  const referenceErrors = validateGuideReferences(guide);
  if (referenceErrors.length) throw new Error(referenceErrors.join(" "));
  const backedIds = new Set(guide.claims.filter((claim) => claim.status === "sourced" &&
    claim.check !== "unconfirmed" && claim.sourceIds.length).map((claim) => claim.id));
  const hasBacking = (ids: string[]) => ids.length > 0 && ids.every((id) => backedIds.has(id));
  let removedUnsupportedContent = false;
  if (guide.verdict === "unclear" || !hasBacking(guide.verdictClaimIds)) {
    if (guide.verdict !== "unclear") removedUnsupportedContent = true;
    guide.verdict = "unclear";
    guide.verdictReason = "The available evidence does not establish which approval gates apply. Confirm the open questions before committing to a launch date.";
  }
  if (!hasBacking(guide.nextActionClaimIds)) {
    guide.nextAction = "Open the provider's official developer documentation and confirm the available authentication and approval path for your audience and intended actions.";
    removedUnsupportedContent = true;
  }
  for (const section of ["requirements", "steps", "blockers", "branches"] as const) {
    const before = guide[section].length;
    // Uncertain findings remain in the evidence list, never executable instructions.
    if (section === "requirements") guide.requirements = guide.requirements.filter((item) => hasBacking(item.claimIds));
    if (section === "steps") guide.steps = guide.steps.filter((item) => hasBacking(item.claimIds));
    if (section === "blockers") guide.blockers = guide.blockers.filter((item) => hasBacking(item.claimIds));
    if (section === "branches") guide.branches = guide.branches.filter((item) => hasBacking(item.claimIds));
    if (guide[section].length !== before) removedUnsupportedContent = true;
  }
  for (const field of ["effort", "wait"] as const) {
    const time = guide[field];
    if (time.basis === "observed" || (time.basis === "documented" && !hasBacking(time.claimIds)) ||
      (field === "wait" && time.basis === "estimate") || time.basis === "unknown") {
      if (time.basis !== "unknown") removedUnsupportedContent = true;
      guide[field] = { label: "Not established", basis: "unknown", claimIds: [],
        explanation: field === "wait" ? "Applicable approval timing could not be established. Confirm it with the provider before planning a launch date." : "Hands-on effort has not been established for this setup." };
    }
  }
  if (removedUnsupportedContent) {
    guide.unresolved = [...guide.unresolved.slice(0, 11), "Some proposed guidance lacked confirmed evidence and was withheld. Resolve the uncertain claims before relying on a complete setup path."];
  }
  const knownUrls = new Set(input.sources.map((source) => normalizeUrl(source.url)));
  for (const step of guide.steps) {
    if (step.link && (!safePublicUrl(step.link) || !knownUrls.has(normalizeUrl(step.link)))) step.link = null;
  }
  const supported = guide.claims.filter((claim) => backedIds.has(claim.id));
  if (!supported.length) {
    guide.completeness = "insufficient";
    guide.verdict = "unclear";
    guide.verdictReason = "The available sources did not establish a reliable setup path.";
  } else if (guide.verdict === "unclear" || !guide.steps.length || guide.claims.some((claim) => claim.status === "uncertain") || guide.unresolved.length) {
    guide.completeness = "partial";
  }
  const errors = validateGuideReferences(guide);
  if (errors.length) throw new Error(errors.join(" "));
  return guide;
}
