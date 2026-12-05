import { z } from "zod";
import type { Scenario } from "./context";
import type { GuideV2 } from "./guide-schema";

export const AudienceSchema = z.enum(["personal", "organization", "external", "unsure"]);
export type Audience = z.infer<typeof AudienceSchema>;
export const audienceLabels: Record<Audience, string> = {
  personal: "Just me", organization: "My organization", external: "External customers",
  unsure: "Not sure yet",
};

export function safePublicUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return false;
    const host = url.hostname.toLowerCase();
    return host.includes(".") && !host.endsWith(".local") && !host.endsWith(".localhost") &&
      host !== "localhost" && !host.includes(":") && !/^\d+(\.\d+){3}$/.test(host);
  } catch { return false; }
}

const PublicUrl = z.string().refine(safePublicUrl, "Use a public HTTP(S) address.");
export const RunInputSchema = z.object({
  provider: z.string().trim().min(2).max(200).refine(
    (value) => !/^[a-z][a-z\d+.-]*:\/\//i.test(value) || safePublicUrl(value),
    "Enter an app name or a public website address.",
  ),
  task: z.string().trim().max(400).default(""),
  audience: AudienceSchema.default("external"),
  idempotencyKey: z.string().uuid(),
});
export type RunInput = z.infer<typeof RunInputSchema> & { context?: Scenario };

export const SourceSchema = z.object({
  id: z.string().min(1).max(40),
  title: z.string().min(1).max(240),
  url: PublicUrl,
  publisher: z.string().max(120),
  kind: z.enum(["official", "secondary", "observation"]),
  checkedAt: z.string(),
});
export const ClaimSchema = z.object({
  id: z.string().min(1).max(40),
  text: z.string().min(1).max(1500),
  conditions: z.string().max(1000),
  status: z.enum(["sourced", "tested", "uncertain"]),
  sourceIds: z.array(z.string()).max(6),
  check: z.enum(["reviewed", "supported", "not_checked", "unconfirmed"]),
  observation: z.string().nullable(),
});
export const TimeEstimateSchema = z.object({
  label: z.string().max(200),
  basis: z.enum(["documented", "estimate", "unknown", "observed"]),
  explanation: z.string().max(800),
  claimIds: z.array(z.string()).max(8),
});
export const StepSchema = z.object({
  id: z.string().max(50),
  title: z.string().max(160),
  detail: z.string().max(1500),
  owner: z.enum(["developer", "agent_assisted", "provider", "customer_admin"]),
  link: PublicUrl.nullable(),
  claimIds: z.array(z.string()).max(10),
});
export const GuideSchema = z.object({
  id: z.string().min(1),
  provider: z.string().min(1).max(120),
  website: PublicUrl,
  summary: z.string().max(800),
  scenario: z.string().max(800),
  audience: AudienceSchema,
  task: z.string().max(400),
  verdict: z.enum(["self_serve", "conditional", "review_required", "restricted", "unclear"]),
  verdictReason: z.string().max(1000),
  verdictClaimIds: z.array(z.string()).max(10),
  effort: TimeEstimateSchema,
  wait: TimeEstimateSchema,
  nextAction: z.string().max(800),
  nextActionClaimIds: z.array(z.string()).max(10),
  requirements: z.array(z.object({ title: z.string(), claimIds: z.array(z.string()) })).max(12),
  steps: z.array(StepSchema).max(12),
  blockers: z.array(z.object({
    title: z.string().max(160), detail: z.string().max(1000),
    nextAction: z.string().max(800), claimIds: z.array(z.string()).max(10),
  })).max(8),
  branches: z.array(z.object({ label: z.string(), detail: z.string(), claimIds: z.array(z.string()) })).max(8),
  claims: z.array(ClaimSchema).max(24),
  sources: z.array(SourceSchema).max(20),
  unresolved: z.array(z.string().max(800)).max(12),
  reviewStatus: z.enum(["manual", "generated", "demo"]),
  completeness: z.enum(["complete", "partial", "insufficient"]),
  checkedAt: z.string(),
  checkCoverage: z.string().max(800),
});
export type Guide = z.infer<typeof GuideSchema>;
export type Claim = z.infer<typeof ClaimSchema>;
export type Source = z.infer<typeof SourceSchema>;

export const VerdictLabels: Record<Guide["verdict"], string> = {
  self_serve: "Self-serve setup", conditional: "Depends on your use case",
  review_required: "Plan for provider review", restricted: "Access is gated", unclear: "More evidence needed",
};

export const RunStatusSchema = z.enum(["queued", "researching", "checking", "formatting", "complete", "partial", "insufficient", "needs_clarification", "failed", "timed_out"]);
export type RunStatus = z.infer<typeof RunStatusSchema>;
export const activeStatuses: RunStatus[] = ["queued", "researching", "checking", "formatting"];
export type Run = {
  id: string; input: RunInput; status: RunStatus; stageMessage: string;
  createdAt: string; deadlineAt: string; guide: Guide | GuideV2 | null;
  candidates: { name: string; website: string; description: string }[];
  error: string | null; discoveredSources: Source[];
  usage: Record<string, unknown>;
};
