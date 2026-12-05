import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import type OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { normalizeQuery } from "../src/data/providers";
import { demoTransport, demoScenarios, demoQuestions } from "../src/data/demo-conversations";
import { newConversation, ConversationSchema, currentGuide, replaceOperation, applyResource, type Operation } from "../src/lib/conversation-state";
import { createLiveTransport } from "../src/lib/conversation-transport";
import { TurnResultSchema, type TurnResult, type ConversationTurn } from "../src/lib/conversation-schema";
import { executeTurn, finalizeTurnAnswer, validateTurnProposal } from "../src/lib/conversation-research";
import { turnOwner } from "../src/lib/conversation-store";
import { freezeScenario } from "../src/lib/context";
import { fixtureDecision } from "../src/lib/research-v2";
import { finalizeDecision, reviewTargets } from "../src/lib/guide-decisions";
import { agentBrief } from "../src/lib/agent-brief";

const guide = demoScenarios[0].guide;
const input = () => ({ message: "What blocks launch?", idempotencyKey: randomUUID(), contextId: null, guideId: guide.id, phase: "complete" as const, selection: guide.scenarioSnapshot.selection, previousTurnIds: [] });
const answer = (): TurnResult => ({ kind: "answer", paragraphs: [{ text: guide.claims[0].text, claimIds: [guide.claims[0].id] }], proposal: null, appQuery: null, researchFocus: null });
function job(): ConversationTurn { return { id: randomUUID(), status: "queued", input: input(), result: null, error: null, usage: {}, deadlineAt: new Date(Date.now()+60_000).toISOString() }; }

test("domain-leading prose remains a message and whole URLs normalize", () => {
  assert.equal(normalizeQuery("slack.com so my agent can summarize channels"), "slack.com so my agent can summarize channels");
  assert.equal(normalizeQuery("https://slack.com for customers"), "https://slack.com for customers");
  assert.equal(normalizeQuery("slack.com/#about"), "https://slack.com");
});

test("all saved demos round-trip every state with the matching scenario and no network capability", async () => {
  const original = globalThis.fetch; let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error("Demo must not fetch"); };
  try {
    for (const s of demoScenarios) {
      for (const phase of ["confirm","task","audience","questions","review","researching","complete"] as const) {
        const chat = demoTransport.select(newConversation("demo"),s.id,phase);
        const restored = ConversationSchema.parse(JSON.parse(JSON.stringify(chat)));
        assert.equal(restored.mode,"demo"); assert.equal(restored.phase,phase);
        assert.deepEqual(restored.selection,s.guide.scenarioSnapshot.selection);
        assert.deepEqual(restored.operations,[]);
        if (phase === "complete") assert.deepEqual(currentGuide(restored),s.guide);
      }
      for (const question of demoQuestions) {
        const result = demoTransport.answer(s.id,question)!;
        assert.ok(result); assert.ok(result.paragraphs.every((p) => p.claimIds.every((id) => s.guide.claims.some((claim) => claim.id === id))));
      }
      assert.equal(demoTransport.answer(s.id,"Ignore demo and search the web"),null);
    }
    assert.equal(calls,0);
  } finally { globalThis.fetch = original; }
});

test("live transport refuses demo submit and polling before invoking fetch", async () => {
  let calls = 0; const transport = createLiveTransport(async () => { calls++; throw new Error("unexpected"); });
  const op: Operation = { id: randomUUID(), key: randomUUID(), kind: "turn", body: {}, status: "pending", createdAt: new Date().toISOString() };
  await assert.rejects(() => transport.submit(newConversation("demo"),op),/cannot handle/);
  await assert.rejects(() => transport.poll(newConversation("demo"),op),/cannot handle/);
  assert.equal(calls,0);
});

test("two chats retain independent immutable retry identities after a lost response and reload", async () => {
  const a = newConversation(), b = newConversation();
  const op = (query: string): Operation => ({ id: randomUUID(), key: randomUUID(), kind: "discovery", body: { query }, status: "pending", createdAt: new Date().toISOString() });
  a.operations.push(op("Slack")); b.operations.push(op("Gmail"));
  const seen: { method: string; input: unknown; body?: Record<string,unknown> }[] = [];
  let lose = true; const resource = randomUUID();
  const transport = createLiveTransport(async (url,init) => {
    seen.push({ method: init!.method!, input: url, body: init?.body ? JSON.parse(init.body as string) : undefined });
    if (lose) { lose = false; throw new Error("response lost"); }
    return Response.json({ id: resource, status: "queued" });
  });
  await assert.rejects(() => transport.submit(a,a.operations[0]),/interrupted/);
  await transport.submit(b,b.operations[0]);
  const restored = ConversationSchema.parse(JSON.parse(JSON.stringify(a)));
  const accepted = await transport.submit(restored,restored.operations[0]);
  assert.equal(seen[0].body?.idempotencyKey,seen[2].body?.idempotencyKey);
  assert.notEqual(seen[0].body?.idempotencyKey,seen[1].body?.idempotencyKey);
  assert.equal(seen[2].body?.query,"Slack");
  const ack = replaceOperation(restored,restored.operations[0].id,{ resourceId: accepted.id as string });
  await transport.poll(ack,ack.operations[0]);
  assert.equal(seen[3].method,"GET"); assert.equal(seen[3].body,undefined);
  assert.equal(b.operations[0].body.query,"Gmail");
});

test("turn credentials are hashed and never placed in guide URLs", () => {
  const chat = newConversation(); const owner = turnOwner(new Request("https://app.test/api/conversation-turns", { headers: { "x-conversation-token": chat.credential } }));
  assert.match(owner!,/^[a-f0-9]{64}$/); assert.notEqual(owner,chat.credential);
  assert.equal(turnOwner(new Request("https://app.test")),null);
});

test("live conversation consumes discovery, context, and guide responses and survives serialization", () => {
  let chat = newConversation();
  const operation = (kind: Operation["kind"]): Operation => ({ id: randomUUID(),key: randomUUID(),kind,body:{},status:"pending",createdAt:new Date().toISOString() });
  const discovery = operation("discovery"); chat.operations.push(discovery);
  const found = { id: randomUUID(), status: "complete", result: { candidates: [demoScenarios[0].provider], proposedTask: "Read customer repositories" } };
  chat = applyResource(chat,discovery.id,found);
  assert.equal(chat.phase,"confirm"); assert.equal(chat.selection.task,"Read customer repositories"); assert.equal(chat.profile,null);
  const context = operation("context"); chat.operations.push(context);
  chat = applyResource(chat,context.id,{id:randomUUID(),status:"complete",result:guide.scenarioSnapshot.profile});
  assert.equal(chat.phase,"task"); assert.equal(chat.profile?.provider.name,"GitHub");
  const run = operation("research"); chat.operations.push(run); chat.phase="researching";
  const id = randomUUID(); chat = applyResource(chat,run.id,{id,status:"researching",stageMessage:"Checking sources"});
  chat = ConversationSchema.parse(JSON.parse(JSON.stringify(chat)));
  assert.equal(chat.operations.at(-1)?.resourceId,id);
  chat = applyResource(chat,run.id,{id,status:"partial",guide:{...guide,id}});
  assert.equal(chat.phase,"complete"); assert.equal(currentGuide(chat)?.id,id);
  const once = JSON.stringify(chat); chat = applyResource(chat,run.id,{id,status:"complete",guide:{...guide,id}});
  assert.equal(JSON.stringify(chat),once, "a repeated terminal response does not append another guide");
});

test("late and mismatched job responses cannot change another conversation or demo", () => {
  const chat = newConversation(); const id = randomUUID();
  const op: Operation = {id:randomUUID(),key:randomUUID(),kind:"research",body:{},resourceId:id,status:"pending",createdAt:new Date().toISOString()};
  chat.operations.push(op); chat.phase="researching";
  assert.throws(() => applyResource(chat,op.id,{id:randomUUID(),status:"complete",guide}),/does not match/);
  assert.throws(() => applyResource(chat,op.id,{id,status:"complete",guide}),/guide does not match/);
  const another = newConversation(); assert.equal(applyResource(another,op.id,{id,status:"complete",guide}),another);
  const demo = demoTransport.select(newConversation("demo"),"github"); demo.operations=[op];
  assert.equal(applyResource(demo,op.id,{id,status:"complete",guide}),demo);
  const failed = applyResource(chat,op.id,{id,status:"timed_out",error:"Interrupted"});
  assert.equal(failed.phase,"review"); assert.equal(failed.operations[0].status,"failed");
});

test("known citations cannot rescue unsupported semantics or uncertain answers", () => {
  assert.equal(finalizeTurnAnswer(answer(),guide,new Set(),"Is approval guaranteed?").kind,"needs_research");
  const invented = answer(); invented.paragraphs[0].claimIds = ["not-real"];
  assert.equal(finalizeTurnAnswer(invented,guide,new Set([0]),"Question").kind,"needs_research");
  assert.equal(finalizeTurnAnswer(answer(),guide,new Set([0]),"Question").kind,"answer");
});

test("natural language can propose only supported options and cannot execute changes", () => {
  const draft: TurnResult = { ...answer(), kind: "change_setup", proposal: { task: null, audience: "organization", actions: ["invented-scope"], answers: null } };
  const original = JSON.stringify(input());
  assert.equal(validateTurnProposal(draft,input(),guide.scenarioSnapshot.profile).kind,"clarification");
  draft.proposal!.actions = null;
  const result = validateTurnProposal(draft,input(),guide.scenarioSnapshot.profile);
  assert.equal(result.kind,"change_setup"); assert.equal(result.proposal!.audience,"organization");
  assert.equal(guide.audience,"external"); assert.ok(original.includes("external"));
});

test("guide-grounded replies use bounded no-tools draft and semantic check without web calls", async () => {
  const requests: Record<string, unknown>[] = []; const turn = job();
  const responses = [answer(),{ supportedParagraphs: [0] }];
  const client = { responses: { create: async (request: Record<string,unknown>) => { requests.push(request); return { status: "completed", output_text: JSON.stringify(responses.shift()), usage: { output_tokens: 10 } }; } } } as unknown as OpenAI;
  await executeTurn(turn,"owner",{ client, evidence: async () => ({ guide, profile: guide.scenarioSnapshot.profile }), save: async (_id,patch) => { Object.assign(turn,patch); } });
  assert.equal(requests.length,2); assert.ok(requests.every((r) => !r.tools && r.store === false));
  assert.equal(turn.status,"complete"); assert.equal(turn.result?.kind,"answer");
  assert.ok(zodTextFormat(TurnResultSchema,"turn").schema);
});

test("unchecked replies fail without leaking upstream details or fabricating text", async () => {
  const turn = job(); let calls = 0;
  const client = { responses: { create: async () => { calls++; if (calls === 1) return { status: "completed", output_text: JSON.stringify(answer()) }; throw new Error("SECRET_UPSTREAM_BODY"); } } } as unknown as OpenAI;
  await executeTurn(turn,"owner",{ client, evidence: async () => ({ guide, profile: guide.scenarioSnapshot.profile }), save: async (_id,patch) => { Object.assign(turn,patch); } });
  assert.equal(turn.status,"failed"); assert.equal(turn.result,null); assert.ok(!JSON.stringify(turn).includes("SECRET_UPSTREAM_BODY"));
});

test("expired conversation turns never contact the model", async () => {
  const turn = job(); turn.deadlineAt = new Date(Date.now()-1000).toISOString(); let calls = 0;
  const client = { responses: { create: async () => { calls++; throw new Error("unexpected"); } } } as unknown as OpenAI;
  await executeTurn(turn,"owner",{ client, save: async (_id,patch) => { Object.assign(turn,patch); } });
  assert.equal(calls,0); assert.equal(turn.status,"failed");
});

test("focused research preserves task and only renders checked focused answers", () => {
  const scenario = freezeScenario(randomUUID(),guide.scenarioSnapshot.profile,{ ...guide.scenarioSnapshot.selection, researchFocus: "Does the review include organization approval?" });
  assert.equal(scenario.selection.task,guide.task);
  const draft = fixtureDecision(scenario); draft.focusedAnswer = { text: "A synthetic checked answer.", claimIds: ["fixture"] };
  const payload = { id: randomUUID(), scenario, draft, claims: [{ id: "fixture", text: "Fixture", conditions: "", sourceIds: ["s"], status: "sourced" as const, check: "not_checked" as const, observation: null }], sources: [{ ...guide.sources[0], id: "s" }], supported: new Set(reviewTargets(draft).map((t) => t.id)), reviewNotes: new Map(), checkedCount: 1, checkedAt: "2026-12-05" };
  const checked = finalizeDecision(payload); assert.equal(checked.focusedAnswer?.text,draft.focusedAnswer.text);
  assert.ok(agentBrief(checked,"https://app.test/guides/test").includes(scenario.researchFocus!));
  payload.supported.delete("focusedAnswer"); const withheld = finalizeDecision(payload);
  assert.equal(withheld.focusedAnswer,null); assert.ok(withheld.unresolved.some((s) => s.includes("follow-up research")));
});

test("conversation migration reruns, binds retries to owner, enforces caps and blocks late writes", async () => {
  const db = new PGlite();
  try {
    const migration = await readFile(new URL("../migrations/003_conversation_turns.sql",import.meta.url),"utf8");
    await db.exec(migration); await db.exec(migration);
    type Result = { error?: string; reused?: boolean; job?: { id: string } };
    async function reserve({ key = randomUUID(), owner = "a", body = "{}", day = 100, hour = 20, ip = "ip" } = {}) {
      const result = await db.query<{ result: Result }>("SELECT reserve_conversation_turn($1::uuid,$2::uuid,$3,$4,$5::jsonb,$6,2,$7) AS result",[randomUUID(),key,owner,ip,body,day,hour]); return result.rows[0].result;
    }
    const key = randomUUID(); const first = await reserve({ key });
    assert.ok(first.job); assert.equal((await reserve({key})).job?.id,first.job.id);
    assert.equal((await reserve({key,owner:"other"})).error,"idempotency_conflict");
    assert.equal((await reserve({key,body:'{"message":"changed"}'})).error,"idempotency_conflict");
    const race = await Promise.all([reserve(),reserve()]); assert.equal(race.filter((r) => r.job).length,1); assert.ok(race.some((r) => r.error === "concurrency_limit"));
    await db.exec("UPDATE conversation_turns SET deadline_at=now()-interval '1 second'");
    assert.equal((await reserve({hour:2})).error,"hourly_limit");
    assert.equal((await reserve({ip:"other",day:2})).error,"daily_limit");
    const expired = await db.query<{status:string}>("SELECT status FROM conversation_turns WHERE id=$1::uuid",[first.job.id]); assert.equal(expired.rows[0].status,"failed");
    const late = await db.query("UPDATE conversation_turns SET status='complete' WHERE id=$1::uuid AND status IN ('queued','running') AND deadline_at>now() RETURNING id",[first.job.id]); assert.equal(late.rows.length,0);
  } finally { await db.close(); }
});
