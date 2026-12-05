import { z } from "zod";
import { GuideSchema, StepSchema } from "./schema";
import { ScenarioSchema } from "./context";

export const GateSchema = z.object({
  id: z.string().regex(/^[a-zA-Z0-9_-]{1,50}$/), title: z.string().min(1).max(160),
  category: z.enum(["registration", "permissions", "provider_review", "customer_admin", "distribution"]),
  rule: z.string().min(1).max(800), conditions: z.string().max(800),
  applicability: z.enum(["required", "not_required", "unknown"]),
  reason: z.string().min(1).max(800), answerIds: z.array(z.string()).max(5),
  claimIds: z.array(z.string()).max(8), critical: z.boolean(),
  resolution: z.string().max(600),
});
export type Gate = z.infer<typeof GateSchema>;
export const FocusedAnswerSchema = z.object({ text: z.string().max(1600), claimIds: z.array(z.string()).min(1).max(8) });
export const PlannedStepSchema = StepSchema.extend({
  gateIds: z.array(z.string()).min(1).max(8), dependsOn: z.array(z.string()).max(7),
  state: z.enum(["ready", "conditional", "withheld"]),
});
export const DecisionSchema = z.object({
  verdict: GuideSchema.shape.verdict, verdictReason: GuideSchema.shape.verdictReason,
  verdictClaimIds: GuideSchema.shape.verdictClaimIds,
  effort: GuideSchema.shape.effort, wait: GuideSchema.shape.wait,
  nextAction: GuideSchema.shape.nextAction, nextActionClaimIds: GuideSchema.shape.nextActionClaimIds,
  gates: z.array(GateSchema).max(8), steps: z.array(PlannedStepSchema).max(8),
  unresolved: z.array(z.string().max(800)).max(12),
  focusedAnswer: FocusedAnswerSchema.nullable().optional(),
});
export type Decision = z.infer<typeof DecisionSchema>;
export const GuideV2Schema = GuideSchema.extend({
  schemaVersion: z.literal(2), scenarioSnapshot: ScenarioSchema,
  gates: z.array(GateSchema).max(8), steps: z.array(PlannedStepSchema).max(8),
  focusedAnswer: FocusedAnswerSchema.nullable().optional(),
});
export type GuideV2 = z.infer<typeof GuideV2Schema>;
export type AnyGuide = z.infer<typeof GuideSchema> | GuideV2;
export function isGuideV2(guide: AnyGuide): guide is GuideV2 { return "schemaVersion" in guide && guide.schemaVersion === 2; }
export function parseStoredGuide(value: unknown): AnyGuide {
  if (value && typeof value === "object" && "schemaVersion" in value) return GuideV2Schema.parse(value);
  return GuideSchema.parse(value);
}
