import { curatedGuides } from "./guides";
import { knownProviders } from "./providers";
import type { Conversation, Phase } from "../lib/conversation-state";
import { message, decisionMessage } from "../lib/conversation-state";
import type { TurnResult } from "../lib/conversation-schema";

export const demoScenarios = curatedGuides.map((guide) => ({
  id: guide.id, provider: knownProviders.find((p) => p.guideId === guide.id)!, guide,
  label: guide.id === "github" ? "A self-serve starting point" : guide.id === "slack" ? "Distribution changes the path" : "Permissions and approval gates",
  prompt: guide.id === "github" ? "Connect GitHub so my agent can help customers with their repositories." : guide.id === "slack" ? "Connect Slack so my agent can read channel history and respond for customers." : "Connect Gmail so my agent can summarize customer inboxes on my server.",
}));
export const demoQuestions = ["What blocks launch?", "What can an agent do?", "What if the audience changes?"];
// Walkthrough labels restate the fixed task. They are not new provider research
// or extra answers inserted into the canonical guide's frozen scenario.
export const demoAssumptions: Record<string, { title: string; answer: string }> = {
  github: { title: "Which GitHub app is this example about?", answer: "A GitHub.com OAuth app acting as each customer" },
  slack: { title: "How will this Slack integration be distributed?", answer: "Commercially, to new customer workspaces" },
  gmail: { title: "Where does the agent process inbox data?", answer: "On a server, for external customers" },
};
export function confirmDemoAssumption(chat: Conversation): Conversation {
  const assumption = chat.demoId ? demoAssumptions[chat.demoId] : null;
  if (chat.mode !== "demo" || chat.phase !== "questions" || !assumption) return chat;
  return { ...chat, phase: "review", messages: [...chat.messages, decisionMessage("Saved example assumes", [{ label: assumption.title, value: assumption.answer }], true)] };
}
export function completeDemo(chat: Conversation): Conversation {
  const scenario = demoScenarios.find((s) => s.id === chat.demoId);
  if (chat.mode !== "demo" || chat.phase !== "researching" || !scenario) return chat;
  return { ...chat, phase: "complete", messages: [...chat.messages, message("assistant", "Here is the saved guide for this exact example.", { guide: scenario.guide })] };
}
export function demoAnswer(id: string, question: string): TurnResult | null {
  const scenario = demoScenarios.find((s) => s.id === id); if (!scenario) return null;
  const match = demoQuestions.findIndex((q) => q.toLowerCase().replace(/[^a-z ]/g, "") === question.toLowerCase().replace(/[^a-z ]/g, ""));
  const guide = scenario.guide;
  if (match === 0) return { kind: "answer", paragraphs: [{ text: guide.verdictReason, claimIds: guide.verdictClaimIds }, { text: guide.nextAction, claimIds: guide.nextActionClaimIds }], proposal: null, appQuery: null, researchFocus: null };
  if (match === 1) {
    const steps = guide.steps.filter((step) => step.owner === "agent_assisted");
    return { kind: "answer", paragraphs: steps.length ? steps.slice(0,3).map((step) => ({ text: `${step.state === "conditional" ? "Conditional — resolve the guide’s prerequisites first. " : step.state === "withheld" ? "Instruction withheld. " : ""}${step.title}: ${step.detail}`, claimIds: step.claimIds })) : [{ text: "This saved guide does not identify a separately verified agent-assisted step. Its checklist shows where you, the provider, or a customer administrator must take over.", claimIds: [] }], proposal: null, appQuery: null, researchFocus: null };
  }
  if (match === 2) return { kind: "needs_research", paragraphs: [{ text: "This is a saved example for external customers. A different audience needs a new applicability check; this example cannot establish that path. Switch to live to confirm a different setup.", claimIds: [] }], proposal: null, appQuery: null, researchFocus: question };
  return null;
}

// Public demo has no network dependency. Every stage is a saved, fixed scenario.
export const demoTransport = {
  select(chat: Conversation, id: string, phase: Phase = "confirm", submittedText?: string): Conversation {
    if (chat.mode !== "demo") throw new Error("Saved transport requires demo mode");
    const s = demoScenarios.find((s) => s.id === id); if (!s) return chat;
    return { ...chat, demoId: id, title: `${s.provider.name} · saved example`, phase, draft: "", operations: [],
      discovery: { id: `demo-${id}`, candidates: [s.provider] }, candidateId: s.provider.id,
      profile: s.guide.scenarioSnapshot.profile, contextId: null, selection: structuredClone(s.guide.scenarioSnapshot.selection), audienceChosen: phase !== "confirm" && phase !== "task" && phase !== "audience", researchFocus: "",
      composerMode: phase === "task" ? "task" : "question", alternateDraft: "",
      messages: [...chat.messages, message("user", submittedText || s.prompt),
        ...(submittedText ? [message("assistant", `We’ll use the saved ${s.provider.name} scenario: ${s.guide.task}`)] : []),
        ...(phase === "complete" ? [message("assistant", "Walkthrough skipped. This is the saved guide for the example’s fixed setup.", { guide: s.guide })] : [])] };
  },
  answer: demoAnswer,
};
