"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Search, ArrowRight, Check, LoaderCircle, ArrowLeft, Info } from "lucide-react";
import { z } from "zod";
import { audienceLabels, type Audience } from "@/lib/schema";
import { AnswersSchema, ProviderSchema, ProviderContextSchema, questionVisibility, type Answers } from "@/lib/context";
import type { PublicPreparation } from "@/lib/preparation-store";
import { SubmissionClient, PreparationClient } from "@/lib/submission";
import { knownMatches } from "@/data/providers";
import { ProviderIcon } from "./brand";

const JobSchema = z.object({ id: z.string().uuid(), kind: z.enum(["discovery", "context"]), status: z.enum(["queued", "running", "complete", "partial", "failed"]), result: z.union([z.object({ candidates: z.array(ProviderSchema).max(4) }), ProviderContextSchema]).nullable(), error: z.string().nullable(), deadlineAt: z.string() });
const DraftSchema = z.object({ version: z.literal(2), entry: z.string().default(""), stage: z.enum(["app", "usecase"]), query: z.string().max(200), discovery: JobSchema.nullable(), context: JobSchema.nullable(), candidateId: z.string(), selection: AnswersSchema, audienceChosen: z.boolean() });
type Draft = z.infer<typeof DraftSchema>;
const draftKey = "oauth-launchpad:setup-draft-v2";
const working = (job: PublicPreparation | null) => Boolean(job && ["queued", "running"].includes(job.status));

export function ResearchForm({ available, reason, demo, initial }: {
  available: boolean; reason: string | null; demo: boolean;
  initial?: { provider?: string; task?: string; audience?: Audience };
}) {
  const router = useRouter();
  const entry = JSON.stringify(initial || {});
  const [draft, setDraft] = useState<Draft>({ version: 2, entry, stage: "app", query: initial?.provider || "", discovery: null, context: null, candidateId: "", selection: { actions: [], task: initial?.task || "", audience: initial?.audience || "unsure", answers: [] }, audienceChosen: Boolean(initial?.audience) });
  const [hydrated, setHydrated] = useState(false);
  const [busy, setBusy] = useState(false); const [error, setError] = useState(""); const [connectionError, setConnectionError] = useState(false);
  const clients = useRef<{ prep: PreparationClient; run: SubmissionClient } | null>(null);
  function getClients() {
    if (!clients.current) {
      let storage: Storage | undefined; try { storage = window.sessionStorage; } catch {}
      clients.current = { prep: new PreparationClient(storage), run: new SubmissionClient(storage) };
    } return clients.current;
  }
  useEffect(() => {
    try {
      const saved = DraftSchema.parse(JSON.parse(sessionStorage.getItem(draftKey) || "null"));
      if (!initial?.provider || saved.entry === entry) setDraft(saved);
    } catch {}
    setHydrated(true);
  }, [initial?.provider, entry]);
  useEffect(() => { if (hydrated) { try { sessionStorage.setItem(draftKey, JSON.stringify(draft)); } catch {} } }, [draft, hydrated]);
  const activeJob = working(draft.context) ? draft.context : working(draft.discovery) ? draft.discovery : null;
  useEffect(() => {
    if (!activeJob) return;
    let disposed = false; let timer: ReturnType<typeof setTimeout>; let failures = 0;
    const poll = async () => {
      try {
        const path = activeJob.kind === "discovery" ? "/api/discoveries" : "/api/provider-contexts";
        const response = await fetch(`${path}/${activeJob.id}`, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
        if (!response.ok) throw new Error("Status unavailable");
        const job = JobSchema.parse(await response.json());
        if (disposed) return;
        setDraft((current) => ({ ...current, [job.kind === "discovery" ? "discovery" : "context"]: job }));
        failures = 0; setConnectionError(false);
        if (working(job)) timer = setTimeout(poll, 1500);
      } catch { if (!disposed) { failures++; setConnectionError(true); timer = setTimeout(poll, Math.min(10_000, failures * 2000)); } }
    };
    timer = setTimeout(poll, 300);
    return () => { disposed = true; clearTimeout(timer); };
  }, [activeJob?.id, activeJob?.kind]);

  const candidates = draft.discovery?.result && "candidates" in draft.discovery.result ? draft.discovery.result.candidates : [];
  const selected = candidates.find((candidate) => candidate.id === draft.candidateId);
  const profile = draft.context?.result && "provider" in draft.context.result ? draft.context.result : null;
  const suggestions = draft.discovery ? [] : knownMatches(draft.query);
  async function search(query = draft.query, retry = false) {
    if (busy || activeJob) return;
    setError(""); setBusy(true);
    try {
      if (retry) getClients().prep.forget("/api/discoveries");
      const job = JobSchema.parse(await getClients().prep.submit("/api/discoveries", { query: query.trim() }));
      setDraft((current) => ({ ...current, query, discovery: job, context: null, candidateId: "", stage: "app" }));
    } catch (error) { setError(error instanceof Error ? error.message : "Lookup unavailable."); }
    finally { setBusy(false); }
  }
  async function confirm() {
    if (!selected || !draft.discovery || busy) return;
    setBusy(true); setError("");
    try {
      if (profile?.provider.id === selected.id && profile.provider.website === selected.website) { setDraft((current) => ({ ...current, stage: "usecase" })); return; }
      const job = JobSchema.parse(await getClients().prep.submit("/api/provider-contexts", { discoveryId: draft.discovery.id, candidateId: selected.id }));
      setDraft((current) => ({ ...current, context: job, stage: "usecase", selection: { ...current.selection, actions: [], answers: [] } }));
    } catch (error) { setError(error instanceof Error ? error.message : "Could not confirm this app."); }
    finally { setBusy(false); }
  }
  function changeCore(field: "actions" | "audience", value: string[] | Audience) {
    setDraft((current) => {
      const next = { ...current.selection, [field]: value } as Answers;
      next.answers = next.answers.filter((answer) => {
        const question = profile?.questions.find((item) => item.id === answer.questionId);
        return question && !question.when.some((condition) => condition.field === field) && questionVisibility(question, next) === "show";
      });
      return { ...current, selection: next, audienceChosen: field === "audience" ? true : current.audienceChosen };
    });
  }
  async function generate(event: React.FormEvent) {
    event.preventDefault(); if (!profile || !draft.context || busy) return;
    if (!draft.audienceChosen) { setError("Choose whose accounts will connect, or select Not sure yet."); return; }
    setBusy(true); setError("");
    try { router.push(await getClients().run.submit({ ...draft.selection, contextId: draft.context.id })); }
    catch (error) { setError(error instanceof Error ? error.message : "Could not start research."); setBusy(false); }
  }
  const visibleQuestions = profile?.questions.filter((question) => draft.audienceChosen && questionVisibility(question, draft.selection) === "show") || [];
  return <section className="research-form setup-flow" aria-label="Create your setup guide">
    <ol className="flow-steps" aria-label="Guide creation progress"><li aria-current={draft.stage === "app" ? "step" : undefined}><span>{draft.stage === "app" ? "1" : <Check size={15} />}</span>Choose app</li><li aria-current={draft.stage === "usecase" ? "step" : undefined}><span>2</span>Your use case</li><li><span>3</span>Your guide</li></ol>
    {draft.stage === "app" ? <>
      <form onSubmit={(event) => { event.preventDefault(); void search(); }}>
        <label className="field-label" htmlFor="provider">Which app?</label>
        <p className="field-help">Find the app first. We’ll work out the setup requirements for your use case next.</p>
        <div className="app-search-row"><div className="provider-input"><Search size={20} /><input id="provider" value={draft.query} required minLength={2} maxLength={200} autoComplete="off" placeholder="App name or website, e.g. Linear or linear.app" disabled={busy || Boolean(activeJob)} onChange={(event) => { setError(""); setDraft((current) => ({ ...current, query: event.target.value, discovery: null, context: null, candidateId: "" })); }} /></div><button className="button primary" disabled={!available || busy || Boolean(activeJob)}>{busy || working(draft.discovery) ? <LoaderCircle className="spin" size={17} /> : <Search size={17} />}Find app</button></div>
      </form>
      {suggestions.length > 0 && <div className="known-suggestions"><span>In the library</span>{suggestions.map((provider) => <div key={provider.id}><button className="text-button" disabled={!available || busy} onClick={() => search(provider.website)}>{provider.name}<ArrowRight size={14} /></button><Link href={`/guides/${provider.guideId}`}>Read example</Link></div>)}</div>}
      {working(draft.discovery) && <p className="inline-status" role="status"><LoaderCircle className="spin" size={17} />Finding matching apps and their official websites…</p>}
      {draft.discovery?.status === "failed" && <div className="notice warning"><div><p>{draft.discovery.error}</p><button className="text-button" onClick={() => search(draft.query, true)}>Try a new lookup</button></div></div>}
      {draft.discovery?.status === "complete" && <div className="app-results"><h3>{candidates.length ? "Pick the app you mean" : "We couldn’t identify that app"}</h3>{!candidates.length && <p className="field-help">Try the official website or a more specific name.</p>}<div className="app-candidates">{candidates.map((candidate) => <button type="button" className={`app-candidate ${selected?.id === candidate.id ? "selected" : ""}`} aria-pressed={selected?.id === candidate.id} key={candidate.id} onClick={() => setDraft((current) => ({ ...current, candidateId: candidate.id }))}><ProviderIcon provider={candidate.name} icon={candidate.icon} /><span><strong>{candidate.name}</strong><small>{new URL(candidate.website).hostname}</small><span className="candidate-description">{candidate.description}</span></span><span className="selection-mark">{selected?.id === candidate.id && <Check size={15} />}</span></button>)}</div></div>}
      {selected && <div className="confirm-app"><p>Use <strong>{selected.name}</strong> at <a href={selected.website} target="_blank" rel="noopener noreferrer">{new URL(selected.website).hostname}</a>?</p><button className="button primary" onClick={confirm} disabled={busy || !available}>Use this app<ArrowRight size={16} /></button></div>}
    </> : <>
      <button className="text-button back-action" onClick={() => { setError(""); setDraft((current) => ({ ...current, stage: "app" })); }} disabled={busy || Boolean(activeJob)}><ArrowLeft size={15} />Change app</button>
      <div className="confirmed-provider"><ProviderIcon provider={profile?.provider.name || selected?.name || "App"} icon={profile?.provider.icon || selected?.icon} /><div><strong>{profile?.provider.name || selected?.name}</strong><span>{profile?.provider.website || selected?.website}</span></div><span className="confirmed-label"><Check size={14} />Confirmed</span></div>
      {working(draft.context) && <p className="inline-status" role="status"><LoaderCircle className="spin" size={17} />Reading developer docs to prepare relevant choices…</p>}
      {profile && <form onSubmit={generate} className="usecase-form">
        {!profile.tailored && <p className="notice">We couldn’t prepare app-specific suggestions. Describe your task below; the full research will investigate it.</p>}
        <fieldset disabled={busy}><legend>What should your agent do?</legend><p className="field-help">Choose all that apply, or describe your own task.</p>
          <div className="action-choices">{profile.actions.map((action) => <label key={action.id} className={draft.selection.actions.includes(action.id) ? "chosen" : ""}><input type="checkbox" checked={draft.selection.actions.includes(action.id)} onChange={(event) => changeCore("actions", event.target.checked ? [...draft.selection.actions, action.id] : draft.selection.actions.filter((id) => id !== action.id))} />{action.label}</label>)}</div>
          <label htmlFor="task" className="field-label">Describe your task <span>{draft.selection.actions.length ? "Optional details" : "Required"}</span></label><textarea id="task" className="text-input task-input" rows={3} maxLength={400} required={!draft.selection.actions.length} value={draft.selection.task} placeholder="e.g. Read issues and create a weekly summary. Still exploring? Say what you want to learn." onChange={(event) => setDraft((current) => ({ ...current, selection: { ...current.selection, task: event.target.value } }))} />
        </fieldset>
        <fieldset disabled={busy}><legend>Whose accounts will connect?</legend><div className="audience-choices">{Object.entries(audienceLabels).map(([value, label]) => <label key={value} className={draft.audienceChosen && draft.selection.audience === value ? "chosen" : ""}><input type="radio" name="audience" value={value} required checked={draft.audienceChosen && draft.selection.audience === value} onChange={() => changeCore("audience", value as Audience)} />{label}</label>)}</div></fieldset>
        {visibleQuestions.map((question) => <fieldset key={question.id} className="followup" disabled={busy}><legend>{question.title}</legend><p className="field-help"><strong>Why this matters:</strong> {question.why}</p><div className="audience-choices">{[...question.options, { id: "unsure", label: "Not sure" }].map((option) => <label key={option.id}><input required type="radio" name={`question-${question.id}`} checked={draft.selection.answers.some((answer) => answer.questionId === question.id && answer.optionId === option.id)} onChange={() => setDraft((current) => ({ ...current, selection: { ...current.selection, answers: [...current.selection.answers.filter((answer) => answer.questionId !== question.id), { questionId: question.id, optionId: option.id }] } }))} />{option.label}</label>)}</div><details className="question-source"><summary>Why we ask this</summary>{question.sourceIds.map((id) => profile.sources.find((source) => source.id === id)).filter(Boolean).map((source) => <a key={source!.id} href={source!.url} target="_blank" rel="noopener noreferrer">{source!.title}</a>)}</details></fieldset>)}
        <div className="setup-summary"><strong>Your guide will cover</strong><p>Your own {profile.provider.name} OAuth app · {draft.audienceChosen ? audienceLabels[draft.selection.audience] : "Choose whose accounts above"}</p><p>{draft.selection.actions.map((id) => profile.actions.find((action) => action.id === id)?.label).join(" · ")}{draft.selection.task ? `${draft.selection.actions.length ? " · " : ""}${draft.selection.task}` : ""}</p></div>
        <div className="form-bottom"><p>We’ll explain what applies and why.<br /><span>Guides are public. Don’t include secrets or private information.</span></p><button className="button primary" type="submit" disabled={!available || busy}>{busy ? <LoaderCircle className="spin" size={17} /> : <ArrowRight size={17} />}{busy ? "Starting research…" : "Generate my guide"}</button></div>
      </form>}
    </>}
    {error && <p className="error-message" role="alert">{error}</p>}
    {connectionError && <p className="notice warning" role="status">Progress updates are interrupted. Reconnecting to the same lookup…</p>}
    {!available && <p className="notice" role="status"><Info size={17} />{reason}</p>}
    {demo && <p className="notice">Local QA mode: synthetic examples, not live provider research.</p>}
  </section>;
}
