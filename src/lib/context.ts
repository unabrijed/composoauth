import { z } from "zod";
import { AudienceSchema, SourceSchema, safePublicUrl, type Audience, type RunInput } from "./schema";

const id = z.string().regex(/^[a-zA-Z0-9_-]{1,50}$/);
export const ProviderSchema = z.object({
  id, name: z.string().min(1).max(120), website: z.string().refine(safePublicUrl),
  description: z.string().max(500), identityUrl: z.string().refine(safePublicUrl),
  icon: z.string().regex(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/).max(100_000).nullable(),
});
export type Provider = z.infer<typeof ProviderSchema>;
export const QuestionSchema = z.object({
  id, title: z.string().min(1).max(240), why: z.string().min(1).max(500),
  options: z.array(z.object({ id, label: z.string().min(1).max(160) })).min(2).max(4),
  // Dependencies refer only to core answers, so cycles and invisible follow-up chains are impossible.
  when: z.array(z.object({ field: z.enum(["actions", "audience"]), values: z.array(z.string()).min(1).max(6) })).max(2),
  sourceIds: z.array(z.string()).min(1).max(4),
});
export const ProviderContextSchema = z.object({
  version: z.literal(1), provider: ProviderSchema,
  actions: z.array(z.object({ id, label: z.string().min(1).max(100), sourceIds: z.array(z.string()).min(1).max(4) })).max(6),
  questions: z.array(QuestionSchema).max(2), sources: z.array(SourceSchema).max(10),
  limitations: z.array(z.string().max(600)).max(8), tailored: z.boolean(),
});
export type ProviderContext = z.infer<typeof ProviderContextSchema>;
export type Question = z.infer<typeof QuestionSchema>;
export const AnswersSchema = z.object({
  actions: z.array(id).max(6), task: z.string().trim().max(400),
  audience: AudienceSchema,
  answers: z.array(z.object({ questionId: id, optionId: id })).max(2),
});
export type Answers = z.infer<typeof AnswersSchema>;
export const ResearchFocusSchema = z.string().trim().max(800).optional();
export const StartGuideSchema = AnswersSchema.extend({ contextId: z.string().uuid(), idempotencyKey: z.string().uuid(), researchFocus: ResearchFocusSchema });
export const ScenarioSchema = z.object({
  contextId: z.string(), profile: ProviderContextSchema, selection: AnswersSchema, researchFocus: ResearchFocusSchema,
});
export type Scenario = z.infer<typeof ScenarioSchema>;

export function questionVisibility(question: Question, selection: Pick<Answers, "actions" | "audience">): "show" | "hide" | "unknown" {
  let unknown = false;
  for (const dependency of question.when) {
    if (dependency.field === "audience") {
      if (selection.audience === "unsure") unknown = true;
      else if (!dependency.values.includes(selection.audience)) return "hide";
    } else {
      if (!selection.actions.length) unknown = true;
      else if (!selection.actions.some((action) => dependency.values.includes(action))) return "hide";
    }
  }
  return unknown ? "unknown" : "show";
}

export function basicContext(provider: Provider, reason: string): ProviderContext {
  return { version: 1, provider, actions: [], questions: [], sources: [], limitations: [reason], tailored: false };
}

export function validateProfile(profile: ProviderContext): ProviderContext {
  const sources = new Set(profile.sources.map((source) => source.id));
  const actions = new Set<string>();
  profile.actions = profile.actions.filter((action) => {
    if (actions.has(action.id) || !action.sourceIds.every((source) => sources.has(source))) return false;
    actions.add(action.id); return true;
  });
  const questions = new Set<string>();
  profile.questions = profile.questions.filter((question) => {
    const valid = !["actions", "audience", "task"].includes(question.id) && !questions.has(question.id) &&
      question.sourceIds.every((source) => sources.has(source)) &&
      new Set(question.options.map((option) => option.id)).size === question.options.length &&
      !question.options.some((option) => option.id === "unsure") &&
      question.when.every((condition) => condition.values.every((value) => condition.field === "actions" ? actions.has(value) : AudienceSchema.safeParse(value).success && value !== "unsure"));
    if (valid) questions.add(question.id);
    return valid;
  });
  return profile;
}

export function freezeScenario(contextId: string, profile: ProviderContext, input: Answers & { researchFocus?: string }): Scenario {
  const selection = AnswersSchema.parse(input);
  selection.actions = [...new Set(selection.actions)].sort();
  selection.answers.sort((a, b) => a.questionId.localeCompare(b.questionId));
  if (selection.actions.some((action) => !profile.actions.some((known) => known.id === action))) throw new Error("Choose actions from this app's suggestions, or describe your task.");
  if (!selection.actions.length && !selection.task) throw new Error("Choose an action or describe what your agent should do. You can write that you are still exploring.");
  const visible = profile.questions.filter((question) => questionVisibility(question, selection) === "show");
  if (new Set(selection.answers.map((answer) => answer.questionId)).size !== selection.answers.length) throw new Error("Answer each question only once.");
  for (const answer of selection.answers) {
    const question = visible.find((item) => item.id === answer.questionId);
    if (!question || (answer.optionId !== "unsure" && !question.options.some((option) => option.id === answer.optionId))) throw new Error("Your questions changed. Review the visible answers before continuing.");
  }
  for (const question of visible) if (!selection.answers.some((answer) => answer.questionId === question.id)) throw new Error("Answer the remaining question or select Not sure.");
  return ScenarioSchema.parse({ contextId, profile, selection, ...(input.researchFocus ? { researchFocus: input.researchFocus } : {}) });
}

export function scenarioFacts(scenario: Scenario) {
  const { profile, selection } = scenario;
  return [
    { id: "audience", label: "Whose accounts", value: selection.audience, known: selection.audience !== "unsure" },
    { id: "actions", label: "Selected actions", value: selection.actions.map((id) => profile.actions.find((a) => a.id === id)?.label).join(", "), known: selection.actions.length > 0 },
    { id: "task", label: "Your description", value: selection.task, known: Boolean(selection.task) },
    ...profile.questions.map((question) => {
      const answer = selection.answers.find((item) => item.questionId === question.id);
      return { id: question.id, label: question.title, value: question.options.find((option) => option.id === answer?.optionId)?.label || "Not established", known: Boolean(answer && answer.optionId !== "unsure") };
    }),
  ];
}

export function runInputForScenario(scenario: Scenario, idempotencyKey: string): RunInput {
  return { provider: scenario.profile.provider.name, task: scenario.selection.task,
    audience: scenario.selection.audience, idempotencyKey, context: scenario };
}
