import { z } from "zod";
import { AnswersSchema, ProviderContextSchema, ProviderSchema, questionVisibility, type Answers, type ProviderContext } from "./context";
import { GuideV2Schema, parseStoredGuide, type AnyGuide } from "./guide-schema";
import { GuideSchema, audienceLabels, type Audience } from "./schema";
import { TurnResultSchema } from "./conversation-schema";

export const PhaseSchema = z.enum(["entry", "confirm", "task", "audience", "questions", "review", "researching", "complete"]);
export type Phase = z.infer<typeof PhaseSchema>;
export const MessageSchema = z.object({ id: z.string(), role: z.enum(["user", "assistant"]), text: z.string(),
  setupPrompt: z.object({ title: z.string(), description: z.string(), provider: ProviderSchema.optional() }).optional(),
  receipt: z.object({ title: z.string(), fields: z.array(z.object({ label: z.string(), value: z.string() })), saved: z.boolean().optional() }).optional(),
  proposalBase: z.object({ contextId: z.string().nullable(), website: z.string(), selection: AnswersSchema }).optional(),
  guide: z.union([GuideV2Schema, GuideSchema]).optional(), result: TurnResultSchema.optional(), guideId: z.string().optional(), applied: z.boolean().optional() });
export type ChatMessage = z.infer<typeof MessageSchema>;
export const OperationSchema = z.object({ id: z.string().uuid(), key: z.string().uuid(), kind: z.enum(["discovery", "context", "research", "turn"]),
  body: z.record(z.string(), z.unknown()), resourceId: z.string().uuid().optional(), status: z.enum(["pending", "complete", "failed"]),
  stageMessage: z.string().optional(), resourceStatus: z.string().optional(), error: z.string().optional(), createdAt: z.string() });
export type Operation = z.infer<typeof OperationSchema>;
export const ConversationSchema = z.object({
  version: z.literal(1), id: z.string().uuid(), mode: z.enum(["live", "demo"]), credential: z.string(), title: z.string().max(180),
  createdAt: z.string(), updatedAt: z.string(), phase: PhaseSchema, draft: z.string().max(2000), messages: z.array(MessageSchema),
  operations: z.array(OperationSchema), profile: ProviderContextSchema.nullable(), contextId: z.string().nullable(),
  discovery: z.object({ id: z.string(), candidates: z.array(ProviderSchema).max(4) }).nullable(), candidateId: z.string(),
  selection: AnswersSchema, audienceChosen: z.boolean(), researchFocus: z.string().max(800), demoId: z.string().nullable(), scrollY: z.number().default(0),
  composerMode: z.enum(["task", "question"]).optional(), alternateDraft: z.string().max(2000).optional(),
});
export type Conversation = z.infer<typeof ConversationSchema>;
export const emptySelection = (): Answers => ({ actions: [], audience: "unsure", task: "", answers: [] });
export function newConversation(mode: Conversation["mode"] = "live"): Conversation {
  const now = new Date().toISOString();
  return { version: 1, id: crypto.randomUUID(), mode, credential: `${crypto.randomUUID()}.${crypto.randomUUID()}`, title: mode === "demo" ? "Saved demo" : "New conversation", createdAt: now, updatedAt: now,
    phase: "entry", draft: "", messages: [], operations: [], profile: null, contextId: null, discovery: null, candidateId: "", selection: emptySelection(), audienceChosen: false, researchFocus: "", demoId: null, scrollY: 0 };
}
export function message(role: ChatMessage["role"], text: string, extra: Partial<ChatMessage> = {}): ChatMessage {
  return { id: crypto.randomUUID(), role, text, ...extra };
}
export function currentGuide(chat: Conversation): AnyGuide | null {
  const value = [...chat.messages].reverse().find((m) => m.guide)?.guide;
  return value ? parseStoredGuide(value) : null;
}
export function pendingOperation(chat: Conversation) { return chat.operations.find((op) => op.status === "pending"); }
export function cleanSelection(profile: ProviderContext, selection: Answers): Answers {
  return { ...selection, actions: [...new Set(selection.actions)].filter((id) => profile.actions.some((a) => a.id === id)),
    answers: selection.answers.filter((a) => profile.questions.some((q) => q.id === a.questionId && questionVisibility(q, selection) === "show" && (a.optionId === "unsure" || q.options.some((o) => o.id === a.optionId)))) };
}
export function nextQuestion(chat: Conversation) {
  return chat.profile?.questions.find((q) => questionVisibility(q, chat.selection) === "show" && !chat.selection.answers.some((a) => a.questionId === q.id));
}
export function questionPhase(chat: Conversation): Phase { return nextQuestion(chat) ? "questions" : "review"; }

export function decisionMessage(title: string, fields: { label: string; value: string }[], saved = false) {
  return message("user", fields.map((field) => `${field.label}: ${field.value}`).join("\n"), { receipt: { title, fields, saved } });
}
export function switchComposerMode(chat: Conversation): Conversation {
  if (chat.phase !== "task") return chat;
  return { ...chat, composerMode: chat.composerMode === "question" ? "task" : "question", draft: chat.alternateDraft || "", alternateDraft: chat.draft };
}
export function editSetup(chat: Conversation): Conversation {
  if (pendingOperation(chat) || chat.mode !== "live" || chat.phase === "task") return chat;
  return { ...chat, phase: "task", composerMode: "task", alternateDraft: chat.draft, draft: chat.selection.task };
}
export function confirmTask(chat: Conversation): Conversation {
  if (chat.phase !== "task" || pendingOperation(chat) || (chat.mode === "live" && chat.composerMode === "question")) return chat;
  const task = chat.mode === "demo" ? chat.selection.task : chat.draft.trim();
  if (task.length > 400 || (!task && !chat.selection.actions.length)) return chat;
  const actions = chat.selection.actions.map((id) => chat.profile?.actions.find((a) => a.id === id)?.label || id).join(", ");
  return { ...chat, phase: "audience", composerMode: "question", draft: chat.mode === "demo" ? chat.draft : chat.alternateDraft || "", alternateDraft: "",
    selection: { ...chat.selection, task }, messages: [...chat.messages, decisionMessage("Intended use", [
      ...(task ? [{ label: "What your agent will do", value: task }] : []), ...(actions ? [{ label: "Selected actions", value: actions }] : []),
    ], chat.mode === "demo")] };
}
export function confirmAudience(chat: Conversation, audience: Audience): Conversation {
  if (chat.phase !== "audience" || pendingOperation(chat) || (chat.mode === "demo" && audience !== chat.selection.audience)) return chat;
  const next = { ...chat, audienceChosen: true, selection: chat.profile ? cleanSelection(chat.profile, { ...chat.selection, audience }) : { ...chat.selection, audience },
    messages: [...chat.messages, decisionMessage("Accounts confirmed", [{ label: "Whose accounts", value: audienceLabels[audience] }], chat.mode === "demo")] };
  return { ...next, phase: chat.mode === "demo" ? "questions" : questionPhase(next) };
}
export function confirmAnswer(chat: Conversation, questionId: string, optionId: string): Conversation {
  const question = nextQuestion(chat);
  const option = optionId === "unsure" ? { label: "Not sure yet" } : question?.options.find((o) => o.id === optionId);
  if (chat.mode !== "live" || chat.phase !== "questions" || pendingOperation(chat) || question?.id !== questionId || !option) return chat;
  const next = { ...chat, selection: { ...chat.selection, answers: [...chat.selection.answers.filter((a) => a.questionId !== questionId), { questionId, optionId }] },
    messages: [...chat.messages, decisionMessage("Answer confirmed", [{ label: question.title, value: option.label }])] };
  return { ...next, phase: questionPhase(next) };
}
function selectionKey(selection: Answers) {
  return JSON.stringify({ task: selection.task, audience: selection.audience, actions: [...selection.actions].sort(), answers: [...selection.answers].sort((a,b) => a.questionId.localeCompare(b.questionId)).map((answer) => [answer.questionId,answer.optionId]) });
}

// Old task cards had a separate field. Move that value into the composer only
// when it cannot overwrite an unsent chat question; no historical receipts added.
export function restoreComposer(chat: Conversation): Conversation {
  if (chat.mode !== "live" || chat.phase !== "task" || chat.composerMode) return chat;
  return chat.draft ? { ...chat, composerMode: "question", alternateDraft: chat.selection.task }
    : { ...chat, composerMode: "task", draft: chat.selection.task };
}
export function canApplyProposal(chat: Conversation, item: ChatMessage): boolean {
  return chat.mode === "live" && !pendingOperation(chat) && !item.applied && Boolean(item.result?.proposal && item.proposalBase &&
    item.proposalBase.contextId === chat.contextId && item.proposalBase.website === chat.profile?.provider.website &&
    selectionKey(item.proposalBase.selection) === selectionKey(chat.selection));
}
export function confirmProposal(chat: Conversation, messageId: string): Conversation {
  const item = chat.messages.find((m) => m.id === messageId);
  if (!item || !canApplyProposal(chat, item) || !chat.profile || !item.result?.proposal) return chat;
  const p = item.result.proposal;
  const selection = cleanSelection(chat.profile, { ...chat.selection, ...(p.task !== null ? { task: p.task } : {}),
    ...(p.audience !== null ? { audience: p.audience } : {}), ...(p.actions !== null ? { actions: p.actions } : {}), answers: p.answers || chat.selection.answers });
  const fields = [
    ...(p.task !== null ? [{ label: "Intended use", value: selection.task }] : []),
    ...(p.audience !== null ? [{ label: "Whose accounts", value: audienceLabels[selection.audience] }] : []),
    ...(p.actions !== null ? [{ label: "Actions", value: selection.actions.map((id) => chat.profile!.actions.find((a) => a.id === id)?.label || id).join(", ") || "None selected" }] : []),
    ...(p.answers || []).map((answer) => { const q = chat.profile!.questions.find((q) => q.id === answer.questionId); return { label: q?.title || answer.questionId, value: q?.options.find((o) => o.id === answer.optionId)?.label || "Not sure yet" }; }),
  ];
  const next = { ...chat, selection, audienceChosen: chat.audienceChosen || p.audience !== null,
    messages: [...chat.messages.map((m) => m.id === item.id ? { ...m, applied: true } : m), decisionMessage("Setup updated", fields)] };
  return { ...next, phase: !selection.task && !selection.actions.length ? "task" : !next.audienceChosen ? "audience" : questionPhase(next) };
}

// Records remain scoped to their originating conversation. A late response never switches the active chat.
export function replaceOperation(chat: Conversation, id: string, patch: Partial<Operation>): Conversation {
  return { ...chat, operations: chat.operations.map((op) => op.id === id ? { ...op, ...patch } : op), updatedAt: new Date().toISOString() };
}


export function applyResource(chat: Conversation, opId: string, data: Record<string, unknown>): Conversation {
  const op = chat.operations.find((item) => item.id === opId); if (!op || op.status !== "pending" || chat.mode !== "live") return chat;
  const id = z.string().uuid().parse(data.id);
  if (op.resourceId && op.resourceId !== id) throw new Error("The response does not match this request.");
  const status = typeof data.status === "string" ? data.status : "queued";
  let next = replaceOperation(chat, opId, { resourceId: id, error: undefined, resourceStatus: status, stageMessage: typeof data.stageMessage === "string" ? data.stageMessage : undefined });
  const failed = ["failed", "timed_out", "needs_clarification"].includes(status) || (status === "insufficient" && !data.guide);
  if (failed) return { ...replaceOperation(next, opId, { status: "failed", error: typeof data.error === "string" ? data.error : "This request could not finish. Start a new attempt when you’re ready." }), phase: op.kind === "research" ? "review" : op.kind === "discovery" ? "entry" : next.phase };
  if (!["complete", "partial", "insufficient"].includes(status)) return next;
  next = replaceOperation(next, opId, { status: "complete" });
  if (op.kind === "discovery") {
    const found = z.object({ candidates: z.array(ProviderSchema).max(4), proposedTask: z.string().max(400).nullable().optional() }).parse(data.result);
    if (!found.candidates.length) return { ...next, phase: "entry", messages: [...next.messages, message("assistant", "I couldn’t establish the app’s identity. Try its official website or a more specific name.")] };
    return { ...next, phase: "confirm", discovery: { id, candidates: found.candidates }, candidateId: found.candidates.length === 1 ? found.candidates[0].id : "",
      selection: { ...next.selection, task: found.proposedTask || next.selection.task }, title: found.candidates.length === 1 ? found.candidates[0].name : "Choose an app" };
  }
  if (op.kind === "context") return { ...next, profile: ProviderContextSchema.parse(data.result), contextId: id, phase: "task", composerMode: "task", draft: next.draft || next.selection.task };
  if (op.kind === "research") {
    if (!data.guide) return { ...replaceOperation(next, opId, { status: "failed", error: "The research did not produce a usable guide. Your previous guide is unchanged." }), phase: "review" };
    const guide = parseStoredGuide(data.guide);
    if (guide.id !== id) throw new Error("The guide does not match this research request.");
    return { ...next, phase: "complete", researchFocus: "", title: `${guide.provider} setup`, messages: [...next.messages, message("assistant", guide.completeness === "complete" ? "Your guide is ready." : "Your guide is ready, with the remaining uncertainties marked.", { guide })] };
  }
  const result = TurnResultSchema.parse(data.result);
  const selection = AnswersSchema.safeParse(op.body.selection);
  const proposalBase = result.proposal && selection.success && chat.profile ? { contextId: typeof op.body.contextId === "string" ? op.body.contextId : null, website: chat.profile.provider.website, selection: selection.data } : undefined;
  return { ...next, messages: [...next.messages, message("assistant", "", { result, proposalBase, guideId: typeof op.body.guideId === "string" ? op.body.guideId : undefined })] };
}
