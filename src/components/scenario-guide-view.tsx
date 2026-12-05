"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Check, Clock3, ArrowRight, ChevronDown, ExternalLink, CircleHelp, UserRound, Sparkles, Building2 } from "lucide-react";
import type { Gate, GuideV2 } from "@/lib/guide-schema";
import { guidePresentation, initialOpenStep } from "@/lib/guide-presentation";
import { scenarioFacts } from "@/lib/context";
import { audienceLabels, VerdictLabels } from "@/lib/schema";
import { ProviderIcon } from "./brand";
import { Evidence } from "./evidence";
import { GuideActions } from "./guide-actions";
import styles from "./scenario-guide.module.css";

const owners = { developer: "You", agent_assisted: "Agent can assist", provider: "Provider", customer_admin: "Customer admin" };
const states = { ready: "Supported instruction", conditional: "Resolve conditions first", withheld: "Instruction unverified" };
const OwnerIcon = { developer: UserRound, agent_assisted: Sparkles, provider: Building2, customer_admin: UserRound };

export function ScenarioGuideView({ guide, embedded = false, instanceId = guide.id, demo = false, onChangeSetup }: {
  guide: GuideV2; embedded?: boolean; instanceId?: string; demo?: boolean; onChangeSetup?: () => void;
}) {
  const Root = embedded ? "div" : "main";
  const anchor = (name: string) => embedded ? `${instanceId}-${name}` : name;
  const [checked, setChecked] = useState<string[]>([]);
  const [open, setOpen] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);
  const storageKey = `oauth-launchpad:${demo ? "demo-checklist" : "checklist"}:${demo ? instanceId : guide.id}`;
  const model = guidePresentation(guide);
  const facts = scenarioFacts(guide.scenarioSnapshot);
  const ready = guide.steps.filter((step) => step.state === "ready");
  const customTask = [facts.find((fact) => fact.id === "actions")?.value, guide.task].filter(Boolean).join(". ").slice(0,400);
  const customize = `/?provider=${encodeURIComponent(guide.website)}&task=${encodeURIComponent(customTask)}&audience=${guide.audience}`;
  useEffect(() => {
    let saved: string[] = [];
    try { const value: unknown = JSON.parse(localStorage.getItem(storageKey) || "[]"); if (Array.isArray(value)) saved = [...new Set(value.filter((id): id is string => typeof id === "string" && guide.steps.some((step) => step.id === id && step.state === "ready")))]; } catch {}
    setChecked(saved); const first = initialOpenStep(guide,saved); setOpen(first ? [first] : []); setLoaded(true);
  }, [storageKey, guide]);
  useEffect(() => {
    function reveal() {
      const step = guide.steps.find((item) => `#${anchor(`step-${item.id}`)}` === window.location.hash);
      if (step) { setOpen((previous) => [...new Set([...previous,step.id])]); requestAnimationFrame(() => document.getElementById(anchor(`step-${step.id}`))?.scrollIntoView({ block:"start",behavior:"instant" })); }
    }
    reveal(); window.addEventListener("hashchange",reveal); return () => window.removeEventListener("hashchange",reveal);
  // The anchor prefix changes only when this guide instance changes.
  }, [guide, instanceId, embedded, loaded]);
  function toggleCheck(id: string) {
    const next = checked.includes(id) ? checked.filter((item) => item !== id) : [...checked,id];
    setChecked(next); try { localStorage.setItem(storageKey,JSON.stringify(next)); } catch {}
  }
  function toggleStep(id: string, trigger: HTMLElement) {
    const top = trigger.getBoundingClientRect().top;
    setOpen((previous) => previous.includes(id) ? previous.filter((item) => item !== id) : [...previous,id]);
    requestAnimationFrame(() => window.scrollBy({ top: trigger.getBoundingClientRect().top - top, behavior:"instant" }));
  }
  function requirement(gate: Gate, prominent = false) {
    return <details key={gate.id} className={`${styles.requirement} ${gate.applicability === "unknown" ? styles.uncertain : ""}`} open={prominent && gate.id === model.attention.find((item) => item.critical && item.applicability === "unknown")?.id ? true : undefined}>
      <summary><span>{gate.title}</span><small>{gate.applicability === "unknown" ? "Needs confirmation" : gate.applicability === "not_required" ? "Not required here" : "Required for this setup"}</small><ChevronDown size={15} /></summary>
      <div className={styles.requirementBody}><p>{gate.reason}</p>{gate.applicability === "unknown" && <p><strong>How to resolve:</strong> {gate.resolution}</p>}
        <details className={styles.rule}><summary>Provider rule and conditions</summary><p>{gate.rule}</p>{gate.conditions && <p>{gate.conditions}</p>}</details>
        <Evidence guide={guide} ids={gate.claimIds} />
      </div>
    </details>;
  }
  return <Root id={embedded ? undefined : "main"} className={`${styles.guide} ${embedded ? styles.embedded : styles.standalone}`}>
    {!embedded && <Link href="/guides" className={styles.back}>Guide library <ArrowRight size={14} /></Link>}
    <header className={styles.heading}><ProviderIcon provider={guide.provider} icon={guide.scenarioSnapshot.profile.provider.icon} /><div><span className={styles.eyebrow}>YOUR OAUTH SETUP PATH</span>{embedded ? <h2>{guide.provider} setup guide</h2> : <h1>{guide.provider} setup guide</h1>}</div></header>
    <p className={styles.scope}>{guide.task || guide.scenario} <span>{audienceLabels[guide.audience]}</span></p>
    <div className={styles.meta}><span><Clock3 size={13} />Checked {guide.checkedAt}</span><span>{guide.reviewStatus === "manual" ? "Sources reviewed" : guide.reviewStatus === "demo" ? "QA fixture" : "AI researched · not manually reviewed"}</span>{demo && <span>Saved example</span>}</div>
    {guide.reviewStatus === "demo" && <p className={styles.warning}>Local QA fixture — not live provider guidance.</p>}
    {guide.completeness !== "complete" && <p className={styles.warning}><CircleHelp size={17} /><span>{guide.completeness === "insufficient" ? "Evidence is insufficient for a reliable setup path." : "Partial guide. Some requirements or instructions still need confirmation."} {model.unresolvedCount > 0 && `${model.unresolvedCount} requirement${model.unresolvedCount === 1 ? "" : "s"} unresolved.`}</span></p>}
    {guide.scenarioSnapshot.researchFocus && <section className={styles.focus}><span className={styles.eyebrow}>YOUR QUESTION</span><h3>{guide.scenarioSnapshot.researchFocus}</h3><p>{guide.focusedAnswer?.text || "The available evidence did not establish an answer to this question."}</p>{guide.focusedAnswer && <Evidence guide={guide} ids={guide.focusedAnswer.claimIds} />}</section>}
    <section id={anchor("overview")} className={styles.overview}><span className={styles.verdict}>{VerdictLabels[guide.verdict]}</span><p>{guide.verdictReason}</p><Evidence guide={guide} ids={guide.verdictClaimIds} /></section>
    <div className={styles.times}>{[{ label:"Hands-on effort", value:guide.effort },{ label:"Approval wait", value:guide.wait }].map(({ label,value }) => <div key={label}><span>{label}<small>{value.basis}</small></span><strong>{value.label}</strong><details><summary>What this estimate covers</summary><p>{value.explanation}</p><Evidence guide={guide} ids={value.claimIds} /></details></div>)}</div>
    <section className={styles.next}><span className={styles.nextIcon}><ArrowRight size={20} /></span><div><span className={styles.eyebrow}>YOUR NEXT MOVE</span><p>{guide.nextAction}</p><Evidence guide={guide} ids={guide.nextActionClaimIds} /></div></section>
    <div id={anchor("requirements")} className={styles.attention}>{model.attention.length > 0 && <><h3>Resolve these requirements</h3>{model.attention.map((gate) => requirement(gate,true))}</>}</div>
    <section id={anchor("checklist")} className={styles.path}><div className={styles.pathHeading}><div><h3>Your setup, step by step</h3><p>{checked.length} of {ready.length} supported steps marked done</p></div>{guide.steps.length > 0 && <button type="button" onClick={(event) => { const button = event.currentTarget; const top = button.getBoundingClientRect().top; setOpen(open.length === guide.steps.length ? [] : guide.steps.map((step) => step.id)); requestAnimationFrame(() => window.scrollBy({top:button.getBoundingClientRect().top-top,behavior:"instant"})); }}>{open.length === guide.steps.length ? "Collapse steps" : "Expand all steps"}</button>}</div>
      <ol className={styles.steps}>{model.steps.map((step,index) => { const Icon = OwnerIcon[step.owner]; const expanded = open.includes(step.id); return <li id={anchor(`step-${step.id}`)} key={step.id} className={`${styles.step} ${checked.includes(step.id) ? styles.done : ""}`}>
        <span className={styles.number} aria-label={`Step ${index+1}`}>{checked.includes(step.id) ? <Check size={17} /> : String(index+1).padStart(2,"0")}</span>
        <div className={styles.stepCard}><h4><button className={styles.stepToggle} type="button" aria-expanded={expanded} aria-controls={anchor(`detail-${step.id}`)} onClick={(event) => toggleStep(step.id,event.currentTarget)}><span><strong>{step.title}</strong><span className={styles.stepMeta}><span><Icon size={13} />{owners[step.owner]}</span><span className={step.state !== "ready" ? styles.conditionLabel : ""}>{states[step.state]}</span>{checked.includes(step.id) && <span>Marked done</span>}</span></span><ChevronDown size={18} className={expanded ? styles.rotated : ""} /></button></h4>
          <div id={anchor(`detail-${step.id}`)} hidden={!expanded} className={styles.stepBody}><p>{step.detail}</p>
            {step.state !== "ready" && <p className={styles.condition}>{step.state === "conditional" ? "Confirm the conditions below before following this step." : "This instruction could not be verified. Resolve its requirements first."}</p>}
            {step.requirements.length > 0 && <div className={styles.stepRequirements}><span className={styles.eyebrow}>WHAT THIS STEP REQUIRES</span>{step.requirements.map((gate) => requirement(gate))}</div>}
            <div className={styles.stepActions}>{step.link && <a href={step.link} target="_blank" rel="noopener noreferrer">Open resource <ExternalLink size={14} /></a>}<Evidence guide={guide} ids={step.claimIds} /></div>
            <label className={styles.complete}><input type="checkbox" checked={checked.includes(step.id)} disabled={step.state !== "ready" || !loaded} onChange={() => toggleCheck(step.id)} aria-label={`Mark ${step.title} complete`} />Mark this step done</label>
          </div>
        </div>
      </li>; })}</ol>
      {!guide.steps.length && <p className={styles.warning}>A reliable checklist could not be established. Start with the next move above.</p>}
      <p className={styles.localNote}>Checkmarks stay in this browser. They do not verify provider approval. “Agent can assist” describes possible help; this app does not perform setup actions.</p>
    </section>
    {guide.unresolved.length > 0 && <details id={anchor("questions")} className={styles.secondary}><summary>What still needs checking <span>{guide.unresolved.length}</span><ChevronDown size={16} /></summary><ul>{guide.unresolved.map((gap,index) => <li key={index}>{gap}</li>)}</ul></details>}
    <details id={anchor("setup")} className={styles.secondary}><summary>Your confirmed setup <ChevronDown size={16} /></summary><dl className={styles.facts}><div><dt>App</dt><dd><a href={guide.website} target="_blank" rel="noopener noreferrer">{guide.provider} · {new URL(guide.website).hostname}</a></dd></div><div><dt>Accounts</dt><dd>{audienceLabels[guide.audience]}</dd></div>{facts.filter((fact) => fact.id !== "audience" && (fact.known || guide.scenarioSnapshot.selection.answers.some((answer) => answer.questionId === fact.id))).map((fact) => <div key={fact.id}><dt>{fact.label}</dt><dd>{fact.value}</dd></div>)}</dl>{onChangeSetup ? <button className={styles.inlineAction} onClick={onChangeSetup}>Change this setup <ArrowRight size={14} /></button> : <Link className={styles.inlineAction} href={customize}>{demo ? "Use your own setup" : "Change use case"}<ArrowRight size={14} /></Link>}</details>
    {model.excluded.length > 0 && <details className={styles.secondary}><summary>Not required for this setup <span>{model.excluded.length}</span><ChevronDown size={16} /></summary>{model.excluded.map((gate) => requirement(gate))}</details>}
    {guide.branches.length > 0 && <details className={styles.secondary}><summary>If your plans change <ChevronDown size={16} /></summary>{guide.branches.map((branch) => <div key={branch.label} className={styles.branch}><h4>{branch.label}</h4><p>{branch.detail}</p><Evidence guide={guide} ids={branch.claimIds} /></div>)}</details>}
    <details id={anchor("sources")} className={styles.secondary}><summary>Sources & evidence <span>{guide.sources.length} sources</span><ChevronDown size={16} /></summary><p>{guide.checkCoverage}</p><Evidence guide={guide} ids={guide.claims.map((claim) => claim.id)} /><div className={styles.sources}>{guide.sources.map((source,index) => <a key={source.id} href={source.url} target="_blank" rel="noopener noreferrer"><span>{String(index+1).padStart(2,"0")}</span><span><strong>{source.title}</strong><small>{source.publisher} · {source.kind} · {source.checkedAt}</small></span><ExternalLink size={14} /></a>)}</div></details>
    <footer className={styles.footer}><GuideActions guide={guide} sharePath={`/guides/${guide.id}`} />{embedded && <Link href={`/guides/${guide.id}`} className={styles.inlineAction}>Open guide page <ExternalLink size={14} /></Link>}</footer>
  </Root>;
}
