import type { GuideV2 } from "./guide-schema";

// Presentation only: never rewrite the checked guide or derive approval from
// browser-local completion. Some saved dependencies are editorial ordering.
export function guidePresentation(guide: GuideV2) {
  const visibleGates = guide.gates.filter((gate) => gate.applicability !== "not_required");
  const attached = new Set(guide.steps.flatMap((step) => step.gateIds));
  return {
    attention: visibleGates.filter((gate) => gate.applicability === "unknown" || !attached.has(gate.id)),
    excluded: guide.gates.filter((gate) => gate.applicability === "not_required"),
    steps: guide.steps.map((step) => ({ ...step, requirements: visibleGates.filter((gate) => step.gateIds.includes(gate.id)) })),
    unresolvedCount: guide.gates.filter((gate) => gate.applicability === "unknown").length,
    criticalUnknown: guide.gates.some((gate) => gate.critical && gate.applicability === "unknown"),
  };
}
export function initialOpenStep(guide: GuideV2, checked: string[]) {
  if (guidePresentation(guide).criticalUnknown) return null;
  return guide.steps.find((step) => step.state === "ready" && !checked.includes(step.id))?.id || null;
}
