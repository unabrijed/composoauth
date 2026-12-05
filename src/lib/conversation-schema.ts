import { z } from "zod";
import { AnswersSchema } from "./context";

export const TurnRequestSchema = z.object({
  message: z.string().trim().min(1).max(2000),
  idempotencyKey: z.string().uuid(),
  contextId: z.string().uuid().nullable(),
  guideId: z.string().regex(/^(github|slack|gmail|[\da-f-]{36})$/i).nullable(),
  phase: z.enum(["confirm", "task", "audience", "questions", "review", "complete"]),
  selection: AnswersSchema,
  previousTurnIds: z.array(z.string().uuid()).max(4),
}).refine((value) => Boolean(value.contextId || value.guideId), "Confirm an app before sending a setup reply.");
export type TurnRequest = z.infer<typeof TurnRequestSchema>;

export const ProposalSchema = z.object({
  task: z.string().max(400).nullable(),
  audience: z.enum(["personal", "organization", "external", "unsure"]).nullable(),
  actions: z.array(z.string()).max(6).nullable(),
  answers: z.array(z.object({ questionId: z.string(), optionId: z.string() })).max(2).nullable(),
});
export const TurnResultSchema = z.object({
  kind: z.enum(["answer", "clarification", "change_setup", "new_app", "needs_research"]),
  paragraphs: z.array(z.object({ text: z.string().max(1200), claimIds: z.array(z.string()).max(8) })).max(4),
  proposal: ProposalSchema.nullable(),
  appQuery: z.string().max(800).nullable(),
  researchFocus: z.string().max(800).nullable(),
});
export type TurnResult = z.infer<typeof TurnResultSchema>;
export type ConversationTurn = {
  id: string; status: "queued" | "running" | "complete" | "failed";
  input: TurnRequest; result: TurnResult | null; error: string | null;
  deadlineAt: string; usage: Record<string, unknown>;
};
export type PublicTurn = Omit<ConversationTurn, "input" | "usage">;
