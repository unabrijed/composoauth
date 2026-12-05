"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Check, LoaderCircle, Search, FileCheck2, ListChecks, AlertCircle, ExternalLink } from "lucide-react";
import { activeStatuses } from "@/lib/schema";
import type { PublicRun } from "@/lib/store";
import { GuideView } from "./guide-view";

const stages = [{ status: "researching", label: "Investigate the provider", detail: "Find the developer portal and applicable setup requirements.", icon: Search }, { status: "checking", label: "Check the important claims", detail: "Revisit evidence for requirements that could block launch.", icon: FileCheck2 }, { status: "formatting", label: "Build your guide", detail: "Organize the findings, unknowns and next actions.", icon: ListChecks }];
export function RunProgress({ initial }: { initial: PublicRun }) {
  const [run, setRun] = useState(initial);
  const [connectionError, setConnectionError] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!activeStatuses.includes(run.status)) return;
    let disposed = false;
    let timeout: ReturnType<typeof setTimeout>;
    let failures = 0;
    async function poll() {
      try {
        const response = await fetch(`/api/runs/${initial.id}`, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
        if (!response.ok) throw new Error("Status unavailable");
        const updated = await response.json() as PublicRun;
        if (disposed) return;
        setRun(updated); setConnectionError(false); failures = 0;
        if (activeStatuses.includes(updated.status)) timeout = setTimeout(poll, 2000);
      } catch { if (!disposed) { setConnectionError(true); failures++; timeout = setTimeout(poll, Math.min(10000, 2000 * failures)); } }
    }
    timeout = setTimeout(poll, 500);
    return () => { disposed = true; clearTimeout(timeout); };
  }, [initial.id, run.status]);
  useEffect(() => {
    if (!activeStatuses.includes(run.status)) return;
    const tick = () => setElapsed(Math.max(0, Math.floor((Date.now() - Date.parse(run.createdAt)) / 1000)));
    tick(); const timer = setInterval(tick, 1000); return () => clearInterval(timer);
  }, [run.createdAt, run.status]);
  if (run.guide) return <GuideView guide={run.guide} />;
  const active = activeStatuses.includes(run.status);
  const stageIndex = stages.findIndex((stage) => stage.status === run.status);
  return <main id="main" className="progress-page"><Link href="/" className="back-link">Back to Launchpad</Link><div className="progress-card"><span className="eyebrow">{active ? "RESEARCH IN PROGRESS" : "RESEARCH UPDATE"}</span><h1>{active ? `Finding the path for ${run.provider}` : run.status === "needs_clarification" ? "Which app did you mean?" : "We couldn’t finish this guide"}</h1><p className="progress-intro">{active ? "We’re looking for the requirements that apply to your integration, with evidence you can inspect." : run.stageMessage}</p>
    {active && <><div className="progress-status" role="status" aria-live="polite"><LoaderCircle className="spin" size={18} /><span>{run.stageMessage}</span><span className="elapsed">{Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")}</span></div><ol className="stage-list">{stages.map((stage, i) => <li key={stage.status} className={i === stageIndex ? "current" : i < stageIndex ? "done" : ""}><span className="stage-icon">{i < stageIndex ? <Check size={19} /> : <stage.icon size={19} />}</span><div><strong>{stage.label}</strong><p>{stage.detail}</p></div></li>)}</ol><p className="progress-footnote">This page is already your shareable link. Refreshing won’t start another run. Research is bounded to four minutes; unavailable evidence stays marked as unknown.</p></>}
    {connectionError && <p className="notice warning" role="status">Progress updates are temporarily unavailable. Reconnecting to this run without starting another.</p>}
    {run.status === "needs_clarification" && <div className="candidate-list">{run.candidates.map((candidate) => <Link key={candidate.website} href={`/?provider=${encodeURIComponent(candidate.website)}&task=${encodeURIComponent(run.task)}&audience=${run.audience}`}><strong>{candidate.name}</strong><span>{candidate.description}</span><small>{candidate.website}</small></Link>)}</div>}
    {!active && run.status !== "needs_clarification" && <><div className="notice warning"><AlertCircle size={19} /><span>{run.error || "There wasn’t enough reliable evidence to prepare an actionable guide. Try the provider’s official website."}</span></div><Link className="button primary" href={`/?provider=${encodeURIComponent(run.provider)}&task=${encodeURIComponent(run.task)}&audience=${run.audience}`}>Start a new attempt</Link></>}
    {run.discoveredSources.length > 0 && <div className="discovered-sources"><h2>Sources found so far</h2>{run.discoveredSources.map((source) => <a key={source.id} href={source.url} target="_blank" rel="noopener noreferrer">{source.title}<ExternalLink size={13} /></a>)}</div>}
  </div></main>;
}
