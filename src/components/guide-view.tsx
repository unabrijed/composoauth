"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { isGuideV2, type AnyGuide } from "@/lib/guide-schema";
import { ScenarioGuideView } from "./scenario-guide-view";
import { GuideActions } from "./guide-actions";
import { Check, Clock3, ExternalLink, FileCheck2, Info, ListChecks, AlertCircle, UserRound, Sparkles, Building2 } from "lucide-react";
import { ProviderIcon } from "./brand";
import { Evidence } from "./evidence";
import { audienceLabels, VerdictLabels, type Guide } from "@/lib/schema";

const ownerLabels = { developer: "You", agent_assisted: "Agent can assist", provider: "Provider", customer_admin: "Customer admin" };
const ownerIcons = { developer: UserRound, agent_assisted: Sparkles, provider: Building2, customer_admin: UserRound };

export function GuideView({ guide }: { guide: AnyGuide }) {
  return isGuideV2(guide) ? <ScenarioGuideView guide={guide} /> : <LegacyGuideView guide={guide} />;
}

function LegacyGuideView({ guide }: { guide: Guide }) {
  const [checked, setChecked] = useState<string[]>([]);
  const storageKey = `oauth-launchpad:checklist:${guide.id}`;
  useEffect(() => {
    try { const saved: unknown = JSON.parse(localStorage.getItem(storageKey) || "[]"); setChecked(Array.isArray(saved) ? saved.filter((id) => typeof id === "string" && guide.steps.some((step) => step.id === id)) : []); }
    catch { setChecked([]); }
  }, [storageKey, guide.steps]);
  function toggle(id: string) {
    const next = checked.includes(id) ? checked.filter((item) => item !== id) : [...checked, id];
    setChecked(next); try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* Private browsing may disable storage. */ }
  }
  return <main id="main" className="guide-shell"><aside className="guide-sidebar"><Link href="/guides" className="back-link">Guide library</Link><div className="sidebar-provider"><ProviderIcon provider={guide.provider} /><strong>{guide.provider}</strong></div><nav aria-label="Guide sections"><a href="#overview">Overview</a><a href="#requirements">Before you start</a><a href="#checklist">Setup checklist <span>{guide.steps.length}</span></a><a href="#branches">Choose your path</a><a href="#blockers">Blockers & next steps</a><a href="#sources">Sources & evidence</a></nav><div className="sidebar-note"><FileCheck2 size={18} /><p>{guide.reviewStatus === "manual" ? "Sources reviewed" : "AI researched"}<br /><span>{guide.checkedAt}</span></p></div></aside>
    <article className="guide-main"><div className="guide-breadcrumb"><Link href="/">composioauth</Link><span>/</span><span>{guide.provider} setup guide</span></div>
      <div className="guide-title-row"><div><span className="eyebrow">OAUTH SETUP GUIDE</span><h1>{guide.provider}</h1></div><GuideActions guide={guide} /></div>
      <p className="notice">Earlier guide format: this is a fixed scenario. Answer-specific requirement explanations were not recorded. Research a new use case for a personalized path.</p><p className="guide-summary">{guide.summary}</p><div className="guide-meta"><span><UserRound size={14} />{audienceLabels[guide.audience]}</span><span><Clock3 size={14} />Checked {guide.checkedAt}</span><span>{guide.sources.length} sources</span></div>
      {guide.reviewStatus !== "manual" && <div className="notice review-notice"><Info size={19} /><div><strong>{guide.reviewStatus === "demo" ? "Local QA fixture — not live research" : "AI-generated; not manually reviewed"}</strong><p>{guide.checkCoverage}</p></div></div>}
      {guide.completeness !== "complete" && <div className="notice warning"><AlertCircle size={19} /><span>{guide.completeness === "insufficient" ? "Insufficient evidence for a reliable setup path." : "Partial guide: some requirements could not be confirmed."} See the open questions below.</span></div>}
      <section id="overview" className="overview-panel"><div className={`verdict-label ${guide.verdict}`}>{VerdictLabels[guide.verdict]}</div><h2>What stands between you and launch?</h2><p>{guide.verdictReason}</p><Evidence guide={guide} ids={guide.verdictClaimIds} /><div className="scenario"><strong>This guide assumes</strong><p>{guide.scenario}</p><Link href={`/?provider=${encodeURIComponent(guide.provider)}&audience=${guide.audience}`}>Research a different use case</Link></div></section>
      <div className="time-grid">{[{ title: "Your hands-on work", icon: ListChecks, time: guide.effort }, { title: "Provider & approval wait", icon: Clock3, time: guide.wait }].map(({ title, icon: Icon, time }) => <div className="time-card" key={title}><div className="time-heading"><Icon size={18} /><span>{title}</span><span className="basis-label">{time.basis}</span></div><h3>{time.label}</h3><p>{time.explanation}</p><Evidence guide={guide} ids={time.claimIds} /></div>)}</div>
      <div className="next-action"><span className="next-action-icon"><Check size={20} /></span><div><span className="eyebrow">YOUR NEXT MOVE</span><p>{guide.nextAction}</p><Evidence guide={guide} ids={guide.nextActionClaimIds} /></div></div>
      <section id="requirements" className="guide-section"><div className="section-heading"><h2>Before you start</h2></div><div className="requirement-grid">{guide.requirements.map((item, i) => <div className="requirement" key={`${item.title}-${i}`}><h3><Check size={16} />{item.title}</h3>{item.claimIds.slice(0, 1).map((id) => <p key={id}>{guide.claims.find((claim) => claim.id === id)?.text}</p>)}<Evidence guide={guide} ids={item.claimIds} /></div>)}</div>{!guide.requirements.length && <p className="muted">Prerequisites could not be established from the available evidence.</p>}</section>
      <section id="checklist" className="guide-section"><div className="section-heading"><h2>Your setup checklist</h2><span className="count-label">{checked.length} of {guide.steps.length} done</span></div><p className="section-description">Progress stays in this browser. Agent assistance describes what an agent could help with; these steps are not run automatically.</p><div className="checklist-progress"><div style={{ width: `${guide.steps.length ? checked.length / guide.steps.length * 100 : 0}%` }} /></div><div className="checklist">{guide.steps.map((step, i) => { const Icon = ownerIcons[step.owner]; return <div key={step.id} className={`checklist-item ${checked.includes(step.id) ? "is-complete" : ""}`}><input type="checkbox" id={`step-${step.id}`} checked={checked.includes(step.id)} onChange={() => toggle(step.id)} aria-label={`Mark ${step.title} complete`} /><div><div className="step-top"><label htmlFor={`step-${step.id}`}><span>{i + 1}.</span> {step.title}</label><span className={`owner-label ${step.owner}`}><Icon size={13} />{ownerLabels[step.owner]}</span></div><p>{step.detail}</p><div className="step-links">{step.link && <a href={step.link} target="_blank" rel="noopener noreferrer">Open resource<ExternalLink size={13} /></a>}<Evidence guide={guide} ids={step.claimIds} /></div></div></div>; })}</div>{!guide.steps.length && <p className="muted">We did not establish enough evidence to provide a setup checklist. Start with the next action above.</p>}</section>
      <section id="branches" className="guide-section"><h2>Different use case, different path</h2><div className="branch-list">{guide.branches.map((branch, i) => <div className="branch" key={i}><h3>{branch.label}</h3><div><p>{branch.detail}</p><Evidence guide={guide} ids={branch.claimIds} /></div></div>)}</div>{!guide.branches.length && <p className="muted">No additional branches were established in this research.</p>}</section>
      <section id="blockers" className="guide-section"><h2>When you hit a blocker</h2><div className="blocker-list">{guide.blockers.map((blocker, i) => <div className="blocker" key={i}><h3><AlertCircle size={18} />{blocker.title}</h3><p>{blocker.detail}</p><p className="blocker-action"><strong>Next step</strong>{blocker.nextAction}</p><Evidence guide={guide} ids={blocker.claimIds} /></div>)}</div>{!guide.blockers.length && <p className="muted">No specific blockers were confirmed. This does not establish that setup is unrestricted.</p>}</section>
      {guide.unresolved.length > 0 && <section className="open-questions"><h2>What we couldn’t verify</h2><ul>{guide.unresolved.map((item, i) => <li key={i}>{item}</li>)}</ul></section>}
      <section id="sources" className="guide-section sources-section"><div className="section-heading"><h2>Evidence, in the open</h2><span className="count-label">{guide.claims.length} claims · {guide.sources.length} sources</span></div><p>{guide.checkCoverage}</p><Evidence guide={guide} ids={guide.claims.map((claim) => claim.id)} /><div className="source-list">{guide.sources.map((source, i) => <a key={source.id} href={source.url} target="_blank" rel="noopener noreferrer"><span className="source-number">{i + 1}</span><div><strong>{source.title}</strong><span>{source.publisher} · {source.kind} · Accessed {source.checkedAt}</span></div><ExternalLink size={15} /></a>)}</div></section>
    </article></main>;
}
