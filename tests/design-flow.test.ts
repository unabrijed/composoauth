import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { ConversationSchema, applyResource, message, newConversation, confirmTask, confirmAudience, confirmAnswer, confirmProposal, canApplyProposal, switchComposerMode, editSetup, restoreComposer, type Conversation, type Operation } from "../src/lib/conversation-state";
import { demoTransport, demoScenarios, confirmDemoAssumption, completeDemo } from "../src/data/demo-conversations";
import { guidePresentation, initialOpenStep } from "../src/lib/guide-presentation";

function setup(): Conversation {
  const chat = newConversation();
  chat.phase = "task"; chat.contextId = randomUUID(); chat.composerMode = "task";
  chat.profile = structuredClone(demoScenarios[0].guide.scenarioSnapshot.profile);
  chat.profile.actions = [{ id:"read",label:"Read repositories",sourceIds:[chat.profile.sources[0].id] }];
  chat.profile.questions = [{ id:"distribution",title:"Will you distribute publicly?",why:"Changes the path",options:[{id:"yes",label:"Yes"},{id:"no",label:"No"}],when:[{field:"audience",values:["external"]}],sourceIds:[chat.profile.sources[0].id] }];
  chat.messages = [message("user","github.com for my agent — keep my exact request")];
  return chat;
}

test("one composer keeps task and question drafts separate across serialization", () => {
  let chat = setup(); chat.draft = "Summarize repository activity";
  chat = switchComposerMode(chat); assert.equal(chat.draft,""); assert.equal(chat.alternateDraft,"Summarize repository activity");
  chat.draft = "Which permissions are needed?";
  chat = ConversationSchema.parse(JSON.parse(JSON.stringify(chat)));
  chat = switchComposerMode(chat); assert.equal(chat.draft,"Summarize repository activity");
  const confirmed = confirmTask(chat);
  assert.equal(confirmed.phase,"audience"); assert.equal(confirmed.selection.task,"Summarize repository activity");
  assert.equal(confirmed.draft,"Which permissions are needed?"); assert.deepEqual(confirmed.operations,[]);
  assert.equal(confirmed.messages[0].text,chat.messages[0].text);
  assert.equal(confirmed.messages.at(-1)?.receipt?.fields[0].value,"Summarize repository activity");
  assert.deepEqual(confirmTask(confirmed),confirmed);
});

test("answer records keep original labels through edits, and inactive choices cannot advance", () => {
  let chat = setup(); chat.draft = "Read repositories"; chat = confirmTask(chat);
  chat = confirmAudience(chat,"external"); const before = structuredClone(chat);
  assert.deepEqual(confirmAnswer(chat,"wrong-question","yes"),chat);
  chat = confirmAnswer(chat,"distribution","yes");
  assert.equal(chat.phase,"review"); assert.equal(chat.messages.at(-1)?.receipt?.fields[0].label,"Will you distribute publicly?");
  assert.deepEqual(confirmAnswer(chat,"distribution","no"),chat);
  const previous = structuredClone(chat.messages);
  chat = editSetup(chat); chat.draft = "New task"; chat = confirmTask(chat); chat = confirmAudience(chat,"personal");
  assert.equal(chat.phase,"review"); assert.deepEqual(chat.selection.answers,[]);
  assert.deepEqual(chat.messages.slice(0,previous.length),previous);
  assert.equal(before.messages.at(-1)?.receipt?.fields[0].value,"External customers");
});

test("legacy v1 histories remain readable without fabricated receipt fields", () => {
  const old = newConversation(); old.messages.push(message("user","Original old message"));
  const loaded = ConversationSchema.parse(JSON.parse(JSON.stringify(old)));
  assert.equal(loaded.version,1); assert.equal(loaded.messages[0].receipt,undefined); assert.equal(loaded.messages[0].text,"Original old message");
});

test("context completion preserves a draft typed during the request", () => {
  const chat = setup(); chat.phase = "confirm"; chat.draft = "My own text while context loads";
  const op: Operation = { id:randomUUID(),key:randomUUID(),kind:"context",status:"pending",body:{},createdAt:new Date().toISOString() }; chat.operations.push(op);
  const result = applyResource(chat,op.id,{id:randomUUID(),status:"complete",result:chat.profile});
  assert.equal(result.draft,chat.draft); assert.equal(result.composerMode,"task");
});

test("proposals are bound to originating context and selection and apply only once", () => {
  let chat = setup(); chat.phase = "review"; chat.selection.task = "Original task";
  const op: Operation = { id:randomUUID(),key:randomUUID(),kind:"turn",status:"pending",body:{contextId:chat.contextId,selection:structuredClone(chat.selection)},createdAt:new Date().toISOString() }; chat.operations.push(op);
  const response = { id:randomUUID(),status:"complete",result:{kind:"change_setup",paragraphs:[],proposal:{task:"Revised task",audience:"external",actions:null,answers:null},appQuery:null,researchFocus:null} };
  chat = applyResource(chat,op.id,response); const proposal = chat.messages.at(-1)!;
  assert.equal(canApplyProposal(chat,proposal),true);
  assert.equal(canApplyProposal({...chat,contextId:randomUUID()},proposal),false);
  assert.equal(canApplyProposal({...chat,selection:{...chat.selection,task:"Another edit"}},proposal),false);
  assert.equal(canApplyProposal(chat,{...proposal,proposalBase:undefined}),false);
  const confirmed = confirmProposal(chat,proposal.id);
  assert.equal(confirmed.selection.task,"Revised task"); assert.equal(confirmed.messages.at(-1)?.receipt?.title,"Setup updated");
  assert.deepEqual(confirmProposal(confirmed,proposal.id),confirmed);
  assert.deepEqual(applyResource(confirmed,op.id,response),confirmed);
});

test("saved walkthrough appends messages, preserves canonical snapshots and completes once", () => {
  for (const scenario of demoScenarios) {
    const snapshot = JSON.stringify(scenario.guide);
    let chat = demoTransport.select(newConversation("demo"),scenario.id,"confirm",`${scenario.provider.name} — my exact message`);
    assert.equal(chat.messages[0].text,`${scenario.provider.name} — my exact message`);
    chat.phase = "task"; chat = confirmTask(chat); chat = confirmAudience(chat,"external"); chat = confirmDemoAssumption(chat);
    assert.equal(chat.phase,"review"); assert.equal(chat.messages.at(-1)?.receipt?.saved,true);
    const before = [...chat.messages]; chat.phase = "researching"; chat = completeDemo(chat);
    assert.deepEqual(chat.messages.slice(0,before.length),before); assert.deepEqual(chat.selection,scenario.guide.scenarioSnapshot.selection);
    assert.equal(JSON.stringify(scenario.guide),snapshot); assert.deepEqual(completeDemo(chat),chat);
    const restored = ConversationSchema.parse(JSON.parse(JSON.stringify(chat)));
    assert.deepEqual(restored.messages,chat.messages); assert.deepEqual(restored.selection,chat.selection);
    const skipped = demoTransport.select(newConversation("demo"),scenario.id,"complete");
    assert.match(skipped.messages.at(-1)!.text,/Walkthrough skipped/);
    assert.equal(skipped.messages.some((m) => m.receipt),false);
  }
});

test("guide presentation retains unknown and unattached gates without promoting steps", () => {
  const guide = structuredClone(demoScenarios.find((s) => s.id === "gmail")!.guide);
  const initial = JSON.stringify(guide); const model = guidePresentation(guide);
  assert.equal(model.criticalUnknown,true); assert.equal(initialOpenStep(guide,[]),null);
  assert.ok(model.attention.some((gate) => gate.applicability === "unknown"));
  assert.deepEqual(model.steps.map((step) => step.id),guide.steps.map((step) => step.id));
  assert.equal(JSON.stringify(guide),initial);
  const unknown = guide.gates.find((gate) => gate.applicability === "unknown")!;
  guide.steps = []; assert.ok(guidePresentation(guide).attention.some((gate) => gate.id === unknown.id));
  assert.equal(initialOpenStep(guide,[]),null);
});

test("browser completion does not change approval, evidence, or dependency state", () => {
  const guide = structuredClone(demoScenarios.find((s) => s.id === "slack")!.guide);
  guide.steps[0].dependsOn = ["missing",guide.steps.at(-1)!.id];
  const before = JSON.stringify(guide); const supported = guide.steps.filter((step) => step.state === "ready");
  assert.equal(initialOpenStep(guide,[]),supported[0]?.id || null);
  assert.equal(initialOpenStep(guide,supported.map((step) => step.id)),null);
  assert.equal(JSON.stringify(guide),before);
  assert.deepEqual(guidePresentation(guide).steps.map((step) => step.state),guide.steps.map((step) => step.state));
});


test("restoring an older task card preserves its separate text and unsent question", () => {
  const old = setup(); delete old.composerMode; old.selection.task = "Original intended use";
  old.draft = "An unsent question";
  const restored = restoreComposer(ConversationSchema.parse(JSON.parse(JSON.stringify(old))));
  assert.equal(restored.composerMode,"question"); assert.equal(restored.draft,"An unsent question");
  assert.equal(switchComposerMode(restored).draft,"Original intended use");
  const withoutQuestion = restoreComposer({...old,draft:""});
  assert.equal(withoutQuestion.composerMode,"task"); assert.equal(withoutQuestion.draft,"Original intended use");
  assert.deepEqual(restored.messages,old.messages);
});
