import { GuideV2Schema, type Gate, type GuideV2 } from "../lib/guide-schema";
import type { Guide } from "../lib/schema";
import type { ProviderContext } from "../lib/context";
import { knownProviders } from "./providers";

// Explicit editorial mappings for the three reviewed examples. Never infer these for stored v1 guides.
export function withCuratedScenario(original: Guide): GuideV2 {
  const guide = structuredClone(original);
  const provider = knownProviders.find((provider) => provider.guideId === guide.id)!;
  const profile: ProviderContext = { version: 1, provider, actions: [], questions: [], sources: guide.sources, limitations: [], tailored: true };
  const gates: Gate[] = [];
  const add = (id: string, title: string, category: Gate["category"], claimIds: string[], reason: string, applicability: Gate["applicability"] = "required", resolution = "") => {
    gates.push({ id, title, category, claimIds, reason, applicability, resolution, critical: true, answerIds: ["audience", "task"],
      rule: claimIds.map((id) => guide.claims.find((claim) => claim.id === id)?.text).filter(Boolean).join(" ").slice(0, 800),
      conditions: guide.scenario.slice(0, 800) });
  };
  const stepGates: Record<string, string[]> = {};
  if (guide.id === "github") {
    guide.task = "Let external customers authorize a GitHub.com OAuth app to act as them; exact scopes and customer organization restrictions still need checking.";
    guide.nextAction = "Map the customer actions to the minimum OAuth scopes, then register the app under its owning account.";
    guide.nextActionClaimIds = ["gh-scopes", "gh-register"];
    add("registration", "Register an app owned by your account or organization", "registration", ["gh-register", "gh-fields", "gh-callbacks"], "This example uses your own GitHub OAuth app, so it needs its own registration and callback details.");
    add("permissions", "Choose permissions for user-delegated actions", "permissions", ["gh-scopes", "gh-app-type"], "The agent acts as each connected customer. Its requested scopes must fit the feature and cannot exceed that user's access.");
    add("authorization", "Validate authorization and token handling", "registration", ["gh-flow", "gh-tokens"], "Customers need to authorize this app before it can act on their behalf; the live expiry configuration must be checked.");
    add("organization", "Customer organization approval", "customer_admin", ["gh-organization"], "External customers may have restricted organization access. This example does not establish any particular customer's policy.", "unknown", "Ask the customer whether organization restrictions apply and request owner approval when required.");
    guide.steps = guide.steps.filter((step) => step.id !== "choose-type");
    Object.assign(stepGates, { register: ["registration"], permissions: ["permissions"], authorize: ["authorization"], organization: ["organization"] });
  } else if (guide.id === "slack") {
    guide.task = "Commercially distribute an agent to new customer workspaces that reads conversation history and responds in Slack.";
    guide.nextAction = "Map the history-reading and response actions to Slack permissions, then check the commercial Marketplace prerequisites.";
    guide.nextActionClaimIds = ["sl-scopes", "sl-commercial", "sl-ready"];
    add("registration", "Create and configure a development app", "registration", ["sl-create", "sl-oauth"], "Your product needs its own Slack app and a development workspace before customer installation can be tested.");
    add("distribution", "Configure installation into customer workspaces", "distribution", ["sl-distribute", "sl-commercial"], "This scenario explicitly targets new external customer workspaces, so a development-workspace installation is insufficient.");
    add("permissions", "Justify conversation-history permissions", "permissions", ["sl-scopes", "sl-history"], "History reading is part of this example. Its scope justification and method limits affect the feature you can launch.");
    add("review", "Prepare for Marketplace eligibility and review", "provider_review", ["sl-ready", "sl-materials", "sl-timeline"], "This is commercial distribution. The example establishes the route, while actual eligibility and review outcome still depend on your product.");
    Object.assign(stepGates, { scope: ["permissions"], create: ["registration"], distribute: ["distribution"], eligibility: ["review"], materials: ["review", "permissions"], review: ["review"] });
  } else {
    guide.nextAction = "Map the inbox-reading feature to the minimum Gmail scopes and document how your server processes that data for verification.";
    guide.nextActionClaimIds = ["gm-scopes", "gm-restricted"];
    add("permissions", "Use the minimum Gmail inbox-reading scopes", "permissions", ["gm-scopes"], "The selected feature reads existing inbox messages. The send-only route does not cover that action.");
    add("registration", "Configure an external OAuth client and consent screen", "registration", ["gm-consent", "gm-client"], "External customers will authorize your own server-based app, so its audience, identity and callback must match that use.");
    add("testing", "Account for Gmail access while the app is in Testing", "registration", ["gm-testing"], "A pilot with external Gmail accounts is subject to the documented Testing limits; it is not evidence of production approval.");
    add("verification", "Prepare restricted-scope verification materials", "provider_review", ["gm-scopes", "gm-materials", "gm-restricted"], "This example reads customer inboxes with restricted permissions and does not select a personal or internal-only exception.");
    add("assessment", "Confirm the applicable security assessment", "provider_review", ["gm-restricted"], "The example processes customer inbox data on a server. The actual data flow and any assessment exception have not been established.", "unknown", "Document the server's data handling and confirm the applicable assessment path with Google's verification guidance.");
    Object.assign(stepGates, { scope: ["permissions"], audience: ["registration"], client: ["registration"], test: ["testing"], "review-materials": ["verification"], assessment: ["assessment"] });
    guide.wait.explanation = "Google publishes an expected six weeks for restricted-scope verification. This is a stage estimate, not a guaranteed launch date; preparation, responsiveness and any assessment dependency add uncertainty.";
  }
  return GuideV2Schema.parse({ ...guide, website: provider.website, schemaVersion: 2,
    scenarioSnapshot: { contextId: `curated-${guide.id}`, profile, selection: { actions: [], task: guide.task, audience: guide.audience, answers: [] } }, gates,
    requirements: gates.filter((gate) => gate.applicability === "required").map((gate) => ({ title: gate.title, claimIds: gate.claimIds })),
    steps: guide.steps.map((step, index) => ({ ...step, gateIds: stepGates[step.id], dependsOn: index ? [guide.steps[index - 1].id] : [], state: stepGates[step.id].some((id) => gates.find((gate) => gate.id === id)?.applicability === "unknown") ? "conditional" : "ready" })),
    completeness: gates.some((gate) => gate.applicability === "unknown") ? "partial" : guide.completeness,
  });
}
