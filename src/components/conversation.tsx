"use client";
import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowUp, ArrowUpRight, ArrowDown, ArrowRight, Check, ChevronDown, ExternalLink, Github, History, MessageCircle, Plus, RotateCcw, Play, Sparkles, Trash2, X } from "lucide-react";
import { useConversation } from "./use-conversation";
import { AgentProgress, ActivityGlyph } from "./agent-loading";
import { BrandMark, BrandName, ProviderIcon } from "./brand";
import { ScenarioGuideView } from "./scenario-guide-view";
import { Evidence } from "./evidence";
import { isGuideV2 } from "@/lib/guide-schema";
import { nextQuestion, cleanSelection, canApplyProposal, type Conversation } from "@/lib/conversation-state";
import { audienceLabels, type Audience } from "@/lib/schema";
import { demoScenarios, demoQuestions, demoTransport, demoAssumptions } from "@/data/demo-conversations";
import styles from "./conversation.module.css";

type Flow = ReturnType<typeof useConversation>;
const audiences = Object.entries(audienceLabels) as [Audience,string][];
function resizeComposerField(element: HTMLTextAreaElement | null) {
  if (!element) return;
  const viewport = window.visualViewport;
  const height = viewport?.scale === 1 ? viewport.height : window.innerHeight;
  const limit = Math.max(56,Math.min(180,height - 260));
  element.style.maxHeight = `${limit}px`;
  element.style.height = "0px";
  element.style.height = `${Math.min(limit,Math.max(28,element.scrollHeight))}px`;
}
function focusComposer() { requestAnimationFrame(() => document.getElementById("conversation-message")?.focus({ preventScroll:true })); }
function AmbientLight({ ribbon }: { ribbon: React.RefObject<HTMLDivElement | null> }) {
  return <div className={styles.ambient} aria-hidden="true"><div ref={ribbon} className={styles.ribbonShift}>{["arc", "fold"].map(name => <img key={name} className={name === "arc" ? styles.glassArc : styles.glassFold} src={`/glass-${name}-1200.webp`} srcSet={`/glass-${name}-640.webp 640w, /glass-${name}-1200.webp 1200w`} sizes="(max-width:700px) 60vw, 48vw" alt="" />)}</div></div>;
}

function Choices({ flow, chat }: { flow: Flow; chat: Conversation }) {
  const demo = chat.mode === "demo";
  const candidate = chat.discovery?.candidates.find((provider) => provider.id === chat.candidateId);
  const question = nextQuestion(chat);
  const latest = chat.messages.at(-1);
  if ((latest && canApplyProposal(chat,latest)) || flow.pending || ["entry","researching","complete"].includes(chat.phase)) return null;
  const change = (fn: (c: Conversation) => Conversation) => flow.update(chat.id,fn);
  const assumption = chat.demoId ? demoAssumptions[chat.demoId] : null;
  return <section className={styles.card} aria-label="Current setup question">
    <div className={styles.cardEyebrow}><Sparkles size={13} />{chat.phase === "confirm" ? "FIRST, THE RIGHT APP" : chat.phase === "review" ? "YOUR SETUP, CONFIRMED" : "ONLY WHAT CHANGES YOUR PATH"}</div>
    {chat.phase === "confirm" && <><h2>Is this the app you mean?</h2><p>Check the name and official website before continuing.</p>
      <div className={styles.candidates}>{chat.discovery?.candidates.map((provider) => <button key={provider.id} className={`${styles.candidate} ${provider.id === chat.candidateId ? styles.selected : ""}`} aria-pressed={provider.id === chat.candidateId} onClick={() => change((c) => ({ ...c,candidateId:provider.id }))}><ProviderIcon provider={provider.name} icon={provider.icon} /><span><strong>{provider.name}</strong><small>{new URL(provider.website).hostname}</small><span>{provider.description}</span></span><span className={styles.radio}>{provider.id === chat.candidateId && <Check size={13} />}</span></button>)}</div>
      <div className={styles.cardActions}>{candidate && <a href={candidate.website} target="_blank" rel="noopener noreferrer">Official website <ExternalLink size={14} /></a>}<button className={styles.primary} disabled={!candidate} onClick={() => void flow.confirmApp()}>Confirm app <ArrowRight size={16} /></button></div>
    </>}
    {chat.phase === "task" && <><h2>What should your agent do?</h2><p>{demo ? "This saved example follows the intended use below." : "Choose the actions that fit, then describe your use case in the box below."}</p>
      {chat.profile!.actions.length > 0 && <div className={styles.options}>{chat.profile!.actions.map((action) => <button key={action.id} aria-pressed={chat.selection.actions.includes(action.id)} className={chat.selection.actions.includes(action.id) ? styles.chosen : ""} disabled={demo} onClick={() => change((c) => ({ ...c,selection:cleanSelection(c.profile!,{ ...c.selection,actions:c.selection.actions.includes(action.id) ? c.selection.actions.filter((id) => id !== action.id) : [...c.selection.actions,action.id] }) }))}>{chat.selection.actions.includes(action.id) && <Check size={14} />}{action.label}</button>)}</div>}
      {demo ? <><p className={styles.savedTask}>{chat.selection.task}</p><div className={styles.cardActions}><span className={styles.note}>Fixed example · no live research</span><button className={styles.primary} onClick={flow.continueTask}>Use this example <ArrowRight size={16} /></button></div></> : <p className={styles.note}>{chat.profile?.tailored ? "Your actions determine the permissions and approval path." : "Tailored choices could not be established. Describe your task so research can investigate it."}</p>}
    </>}
    {chat.phase === "audience" && <><h2>Whose accounts will connect?</h2><p>This determines whether personal, internal, or customer-facing requirements apply.</p><div className={styles.options}>{audiences.map(([value,label]) => <button key={value} disabled={demo && value !== chat.selection.audience} onClick={() => flow.chooseAudience(value)}>{label}<ArrowRight size={14} /></button>)}</div>{demo && <p className={styles.note}>The saved guide covers external customers. Other audiences need their own research.</p>}</>}
    {chat.phase === "questions" && (demo && assumption ? <><h2>{assumption.title}</h2><p>This saved example assumes the answer below. It does not establish the path for a different answer.</p><div className={styles.options}><button onClick={flow.demoAssumption}>{assumption.answer}<ArrowRight size={14} /></button></div></> : question ? <><h2>{question.title}</h2><p>{question.why}</p><div className={styles.options}>{[...question.options,{id:"unsure",label:"Not sure yet"}].map((option) => <button key={option.id} onClick={() => flow.chooseAnswer(question.id,option.id)}>{option.label}<ArrowRight size={14} /></button>)}</div><details className={styles.why}><summary>Why we ask <ChevronDown size={14} /></summary>{question.sourceIds.map((id) => chat.profile!.sources.find((source) => source.id === id)).filter(Boolean).map((source) => <a key={source!.id} href={source!.url} target="_blank" rel="noopener noreferrer">{source!.title}<ExternalLink size={13} /></a>)}</details></> : <><h2>Your answers are ready.</h2><button className={styles.primary} onClick={() => change((c) => ({ ...c,phase:"review" }))}>Review setup</button></>)}
    {chat.phase === "review" && <><h2>Here’s the setup we’ll investigate.</h2><div className={styles.reviewProvider}><ProviderIcon provider={chat.profile!.provider.name} icon={chat.profile!.provider.icon} /><div><strong>{chat.profile!.provider.name}</strong><small>{new URL(chat.profile!.provider.website).hostname}</small></div></div>
      <dl className={styles.summary}><div><dt>Intended use</dt><dd>{chat.selection.task || chat.selection.actions.map((id) => chat.profile!.actions.find((action) => action.id === id)?.label).join(", ")}</dd></div><div><dt>Accounts</dt><dd>{audienceLabels[chat.selection.audience]}</dd></div>{chat.selection.answers.map((answer) => <div key={answer.questionId}><dt>{chat.profile!.questions.find((q) => q.id === answer.questionId)?.title}</dt><dd>{answer.optionId === "unsure" ? "Not sure yet" : chat.profile!.questions.find((q) => q.id === answer.questionId)?.options.find((option) => option.id === answer.optionId)?.label}</dd></div>)}{chat.researchFocus && <div><dt>Research question</dt><dd>{chat.researchFocus}</dd></div>}</dl>
      <div className={styles.cardActions}>{!demo ? <button className={styles.textButton} onClick={() => { flow.edit(); focusComposer(); }}>Edit setup</button> : <span className={styles.note}>Saved scenario</span>}<button className={styles.primary} onClick={() => void flow.research()}>{demo ? "Show saved research" : "Research this setup"}<ArrowRight size={16} /></button></div>
      <p className={styles.note}>{demo ? "A preview of progress, followed by the saved guide. No credits used." : "This starts live research. Your guide will distinguish source support from uncertainty."}</p>
    </>}
  </section>;
}

function SetupPosition({ chat }: { chat: Conversation }) {
  const current = ["entry", "confirm"].includes(chat.phase) ? 0 : ["researching", "complete"].includes(chat.phase) ? 2 : 1;
  return <div className={styles.setupPosition}>
    <span className={styles.setupName}>{chat.profile?.provider.name || "Your integration"}</span>
    <ol aria-label="Setup progress">{["App", "Setup", "Guide"].map((label, index) => <li key={label} aria-current={index === current ? "step" : undefined} data-complete={index < current || chat.phase === "complete"}>
      <span>{index < current || chat.phase === "complete" ? <Check size={11} /> : index + 1}</span>{label}
    </li>)}</ol>
  </div>;
}

function Transcript({ flow, chat }: { flow: Flow; chat: Conversation }) {
  const finished = chat.phase === "complete";
  const messages = chat.messages;
  const failed = [...chat.operations].reverse().find((o) => o.status === "failed");
  const last = chat.operations.at(-1);
  return <>
    {messages.map((m) => {
      const evidence = m.guideId ? chat.messages.find((item) => item.guide?.id === m.guideId)?.guide || demoScenarios.find((s) => s.id === m.guideId)?.guide : undefined;
      return <div key={m.id} className={m.role === "user" ? styles.userMessage : styles.assistantMessage} data-message-id={m.id}>
        {m.role === "assistant" && !m.guide && <span className={styles.assistantMark}><BrandMark size={19} /></span>}
        <div className={styles.messageContent}>{m.setupPrompt && <section className={styles.pastQuestion} aria-label="Previous setup question"><strong>{m.setupPrompt.title}</strong><p>{m.setupPrompt.description}</p>{m.setupPrompt.provider && <div className={styles.pastProvider}><ProviderIcon provider={m.setupPrompt.provider.name} icon={m.setupPrompt.provider.icon} /><div><strong>{m.setupPrompt.provider.name}</strong><a href={m.setupPrompt.provider.website} target="_blank" rel="noopener noreferrer">{new URL(m.setupPrompt.provider.website).hostname}<ExternalLink size={12} /></a><p>{m.setupPrompt.provider.description}</p></div><Check size={16} /></div>}</section>}{m.receipt ? <div className={styles.receipt}><span><Check size={13} />{m.receipt.saved ? "Saved example · " : ""}{m.receipt.title}</span><dl>{m.receipt.fields.map((field,index) => <div key={index}><dt>{field.label}</dt><dd>{field.value}</dd></div>)}</dl></div> : m.text && <p>{m.text}</p>}
          {m.guide && isGuideV2(m.guide) && <div className={styles.guideFrame}><ScenarioGuideView guide={m.guide} embedded instanceId={`message-${m.id}`} demo={chat.mode === "demo"} onChangeSetup={chat.mode === "live" && m.guide.id === [...chat.messages].reverse().find((item) => item.guide)?.guide?.id ? () => { flow.edit(); focusComposer(); } : undefined} /></div>}
          {m.guide && !isGuideV2(m.guide) && <Link className={styles.primary} href={`/guides/${m.guide.id}`}>Open saved guide <ArrowUpRight size={15} /></Link>}
          {m.result && <><div className={styles.answer}>{m.result.paragraphs.map((p,i) => <div key={i}><p>{p.text}</p>{evidence && p.claimIds.length > 0 && <Evidence guide={evidence} ids={p.claimIds} />}</div>)}</div>
            {evidence && <small className={styles.answerBasis}>From this guide · checked {evidence.checkedAt}{chat.mode === "demo" ? " · saved reply" : " · no new web search"}</small>}
            {m.result.kind === "change_setup" && m.result.proposal && !m.applied && <div className={styles.proposal}><dl>{m.result.proposal.task !== null && <div><dt>Intended use</dt><dd>{m.result.proposal.task}</dd></div>}{m.result.proposal.audience !== null && <div><dt>Accounts</dt><dd>{audienceLabels[m.result.proposal.audience]}</dd></div>}{m.result.proposal.actions !== null && <div><dt>Actions</dt><dd>{m.result.proposal.actions.map((id) => chat.profile?.actions.find((a) => a.id === id)?.label || id).join(", ") || "No suggested actions"}</dd></div>}{m.result.proposal.answers?.map((a) => <div key={a.questionId}><dt>{chat.profile?.questions.find((q) => q.id === a.questionId)?.title}</dt><dd>{chat.profile?.questions.find((q) => q.id === a.questionId)?.options.find((o) => o.id === a.optionId)?.label || "Not sure yet"}</dd></div>)}</dl><button className={styles.primary} disabled={!canApplyProposal(chat,m)} onClick={() => flow.applyProposal(m.id)}>{canApplyProposal(chat,m) ? "Confirm change" : flow.pending ? "Request in progress" : "Setup changed — ask again"}<Check size={15} /></button></div>}
            {m.applied && <small className={styles.confirmed}><Check size={13} />Change confirmed</small>}
            {m.result.kind === "new_app" && m.result.appQuery && <button className={styles.secondary} onClick={() => flow.newChat("live",m.result!.appQuery!)}>Start new app chat<Plus size={15} /></button>}
            {m.result.kind === "needs_research" && m.result.researchFocus && <button className={styles.secondary} disabled={Boolean(flow.pending)} onClick={() => chat.mode === "demo" ? flow.newChat("live", `${chat.profile!.provider.website} — ${chat.selection.task}. Question: ${m.result!.researchFocus}`.slice(0,800)) : flow.freshResearch(m.result!.researchFocus!)}>{chat.mode === "demo" ? "Switch to live setup" : "Research this question"}<ArrowUpRight size={15} /></button>}
          </>}
        </div>
      </div>;
    })}
    <Choices flow={flow} chat={chat} />
    {(flow.pending || (chat.mode === "demo" && chat.phase === "researching")) && <div className={styles.progress} data-active-progress><AgentProgress label={chat.mode === "demo" ? "Previewing saved research…" : flow.pending?.kind === "discovery" ? "Finding the official app…" : flow.pending?.kind === "context" ? "Finding the questions that matter…" : flow.pending?.kind === "turn" ? "Preparing a checked reply…" : "Researching your setup…"} startedAt={chat.mode === "live" ? flow.pending?.createdAt : undefined} paused={Boolean(flow.pending?.error)} /><p>{chat.mode === "demo" ? "A preview of the research flow. No sources are being fetched." : flow.pending?.stageMessage || "Your request is saved. You can return to this conversation."}</p>{chat.phase === "researching" && (chat.mode === "demo" ? <button className={styles.secondary} onClick={flow.showSavedGuide}>Show saved result now <ArrowRight size={14} /></button> : <p className={styles.progressStage}>{flow.pending?.resourceStatus === "checking" ? "Checking source support and applicability" : flow.pending?.resourceStatus === "formatting" ? "Preparing the checked guide" : flow.pending?.resourceStatus === "researching" ? "Reading provider documentation" : "Request saved · waiting for research"}</p>)}
      {flow.pending?.error && <div className={styles.error} role="alert"><p>{flow.pending.error}</p><button className={styles.secondary} onClick={() => flow.reconnect(flow.pending!.id)}>Reconnect <RotateCcw size={14} /></button></div>}
      {flow.pending && !flow.pending.resourceId && !flow.pending.error && <button className={styles.textButton} onClick={() => flow.reconnect(flow.pending!.id)}>Reconnect if interrupted</button>}
    </div>}
    {!flow.pending && failed && last?.id === failed.id && <div className={styles.error} role="alert"><p>{failed.error}</p><button className={styles.secondary} onClick={() => flow.reconnect(failed.id)}>Start a new attempt<RotateCcw size={14} /></button></div>}
    {finished && !flow.pending && <div className={styles.followups}><span>Keep exploring</span>{(chat.mode === "demo" ? demoQuestions : ["What blocks launch?", "What can an agent do?", "What if the audience changes?"]).map((q) => <button key={q} onClick={() => { if (chat.draft.trim()) { focusComposer(); return; } flow.update(chat.id,(c) => ({ ...c,draft:q })); focusComposer(); }}>{q}<ArrowUpRight size={14} /></button>)}</div>}
  </>;
}

export function ConversationWorkspace({ available, reason, initial }: { available: boolean; reason: string | null; initial: { provider: string; task: string; audience?: Audience } }) {
  const flow = useConversation(initial);
  const chat = flow.active;
  const [historyOpen,setHistoryOpen] = useState(false);
  const [newResponse,setNewResponse] = useState(false);
  const ribbon = useRef<HTMLDivElement>(null);
  const shell = useRef<HTMLDivElement>(null), composer = useRef<HTMLDivElement>(null), textarea = useRef<HTMLTextAreaElement>(null), end = useRef<HTMLDivElement>(null), dialog = useRef<HTMLDialogElement>(null), historyTrigger = useRef<HTMLButtonElement>(null);
  const nearBottom = useRef(true);
  const dockStart = useRef<DOMRect | null>(null);
  const dockAnimation = useRef<Animation | null>(null);
  const landing = !chat || (!chat.messages.length && chat.phase === "entry");
  useLayoutEffect(() => {
    const from = dockStart.current; dockStart.current = null;
    dockAnimation.current?.cancel();
    if (!landing && from && composer.current && !reduced.current && document.documentElement.dataset.input !== "keyboard" && matchMedia("(pointer:fine)").matches) {
      const to = composer.current.getBoundingClientRect();
      dockAnimation.current = composer.current.animate([{transform:`translate(${from.left-to.left}px,${from.top-to.top}px)`},{transform:"translate(0,0)"}],{duration:380,easing:"cubic-bezier(.16,1,.3,1)"});
    }
    return () => dockAnimation.current?.cancel();
  }, [landing]);
  const activeQuestionId = chat ? nextQuestion(chat)?.id : undefined;
  const reduced = useRef(false);
  const previousCount = useRef(0);
  const followNext = useRef(false);
  const previousView = useRef("");
  const scrollChat = useRef("");
  useLayoutEffect(() => {
    resizeComposerField(textarea.current);
  }, [chat?.draft]);
  useEffect(() => {
    const node = composer.current; if (!node) return;
    const observer = new ResizeObserver(() => shell.current?.style.setProperty("--composer-space",`${node.getBoundingClientRect().height+50}px`));
    observer.observe(node); return () => observer.disconnect();
  }, [flow.ready]);
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)"); reduced.current = media.matches;
    const motion = () => { reduced.current = media.matches; }; media.addEventListener("change",motion);
    const viewport = () => { const v = window.visualViewport; shell.current?.style.setProperty("--keyboard-offset",`${v && v.scale === 1 ? Math.max(0,window.innerHeight-v.height-v.offsetTop) : 0}px`); resizeComposerField(textarea.current); };
    const scroll = () => { nearBottom.current = document.documentElement.scrollHeight-window.innerHeight-window.scrollY<180; if (nearBottom.current) setNewResponse(false); };
    const visibility = () => shell.current?.style.setProperty("--motion-state",document.hidden ? "paused" : "running");
    window.visualViewport?.addEventListener("resize",viewport); window.visualViewport?.addEventListener("scroll",viewport); window.addEventListener("scroll",scroll,{passive:true}); document.addEventListener("visibilitychange",visibility); viewport();
    return () => { media.removeEventListener("change",motion); window.visualViewport?.removeEventListener("resize",viewport); window.visualViewport?.removeEventListener("scroll",viewport); window.removeEventListener("scroll",scroll); document.removeEventListener("visibilitychange",visibility); };
  }, []);
  useEffect(() => {
    const view = `${chat?.phase}:${activeQuestionId}:${chat?.messages.length}:${flow.pending?.id || ""}`;
    if (scrollChat.current !== chat?.id) { scrollChat.current = chat?.id || ""; previousView.current = view; followNext.current = false; return; }
    if (previousView.current === view) return;
    previousView.current = view;
    if (!followNext.current && !nearBottom.current) { setNewResponse(true); return; }
    followNext.current = false;
    let frame2 = 0;
    const frame = requestAnimationFrame(() => { frame2 = requestAnimationFrame(() => {
      const latest = chat?.messages.at(-1);
      const target = document.querySelector<HTMLElement>('section[aria-label="Current setup question"]') || document.querySelector<HTMLElement>('[data-active-progress]') || (latest ? document.querySelector<HTMLElement>(`[data-message-id="${latest.id}"]`) : null);
      if (target) {
        const header = document.querySelector('header')?.getBoundingClientRect().height || 76;
        window.scrollTo({ top: Math.max(0,window.scrollY + target.getBoundingClientRect().top - header - 20), behavior: reduced.current || document.documentElement.dataset.input === "keyboard" ? "instant" : "smooth" });
      }
      setNewResponse(false);
    }); });
    return () => { cancelAnimationFrame(frame); cancelAnimationFrame(frame2); };
  }, [chat?.phase, activeQuestionId, chat?.messages.length, flow.pending?.id, chat?.id]);
  useEffect(() => { previousCount.current = chat?.messages.length || 0; setNewResponse(false); requestAnimationFrame(() => window.scrollTo({ top: chat?.scrollY || 0, behavior: "instant" })); }, [chat?.id]);
  useEffect(() => {
    if (flow.pending || chat?.draft || !nearBottom.current || document.activeElement === textarea.current || !matchMedia("(pointer: fine)").matches) return;
    const heading = document.querySelector<HTMLElement>('section[aria-label="Current setup question"] h2');
    if (heading) { heading.tabIndex = -1; heading.focus({ preventScroll: true }); }
  }, [chat?.phase, activeQuestionId, flow.pending?.id]);
  useEffect(() => {
    if (historyOpen) { textarea.current?.blur(); dialog.current?.showModal(); }
    else if (dialog.current?.open) { dialog.current.close(); historyTrigger.current?.focus(); }
  }, [historyOpen]);
  useEffect(() => {
    const keyboard = () => { document.documentElement.dataset.input = "keyboard"; };
    const pointer = () => { document.documentElement.dataset.input = "pointer"; };
    window.addEventListener("keydown",keyboard); window.addEventListener("pointerdown",pointer);
    return () => { window.removeEventListener("keydown",keyboard); window.removeEventListener("pointerdown",pointer); };
  }, []);
  const isEmpty = !chat || (!chat.messages.length && chat.phase === "entry");
  const demo = chat?.mode === "demo";
  const disabled = !flow.ready || (!demo && !available) || Boolean(flow.pending) || chat?.phase === "researching";
  const taskInput = !demo && chat?.phase === "task" && chat.composerMode !== "question";
  const canSend = Boolean(chat?.draft.trim() || (taskInput && chat?.selection.actions.length));
  const placeholder = demo ? chat?.phase === "complete" ? "Ask one of the saved follow-up questions…" : "Explore the saved choices above…" : !chat || chat.phase === "entry" ? "Which app, and what should your agent do?" : chat.phase === "confirm" ? "Different app? Try its name or website…" : taskInput ? "Describe what your agent should do…" : chat.phase === "complete" ? "Ask about a step, a requirement, or a blocker…" : chat.composerMode === "question" && chat.phase === "task" ? "Ask about this setup step…" : "Answer here, or ask about the choices above…";
  function switchChat(id: string) { if (chat) flow.update(chat.id,(c) => ({ ...c, scrollY: window.scrollY })); flow.activate(id); setHistoryOpen(false); }
  function send(event?: React.FormEvent) { event?.preventDefault(); if (!disabled && canSend) { nearBottom.current = true; followNext.current = true; if (isEmpty) dockStart.current = composer.current?.getBoundingClientRect() || null; void flow.send(); } }

  return <div className={`${styles.shell} ${!isEmpty ? styles.started : ""} ${chat?.draft ? styles.typing : ""} ${!flow.ready ? styles.restoring : ""}`} ref={shell} onClickCapture={(event) => { if ((event.target as HTMLElement).closest('section[aria-label="Current setup question"] button, [data-demo-picker] button')) followNext.current = true; }} onPointerMove={(event) => { if (isEmpty && !chat?.draft && !reduced.current && event.pointerType === "mouse" && ribbon.current) ribbon.current.style.transform = `translate3d(${(event.clientX / innerWidth - .5) * 12}px,${(event.clientY / innerHeight - .5) * 8}px,0)`; }}>
    <AmbientLight ribbon={ribbon} />
    <header className={styles.header}><Link href="/" className={styles.wordmark} aria-label="composioauth home"><span><BrandMark size={25} /></span><BrandName /></Link><nav aria-label="Conversation navigation"><Link className={styles.navLink} href="/guides">Guide library</Link><Link className={styles.navLink} href="/method">Method</Link><button ref={historyTrigger} className={styles.iconButton} onClick={() => setHistoryOpen(true)} disabled={!flow.ready} aria-label="Chat history" title="Chat history"><History size={19} /></button><button className={styles.iconButton} onClick={() => flow.newChat(chat?.mode || "live")} disabled={!flow.ready} aria-label="New chat" title="New chat"><Plus size={21} /></button>{demo ? <button className={styles.demoButton} onClick={flow.exitDemo}>Exit demo <X size={14} /></button> : <button className={styles.demoButton} onClick={() => flow.demo()} disabled={!flow.ready}><Play size={13} fill="currentColor" />Demo</button>}</nav></header>
    <main id="main" className={styles.main}>
      {isEmpty ? <section className={styles.hero}><div className={styles.eyebrow}><span />{demo ? "TAKE A LOOK AROUND" : "THE WORK BEFORE “CONNECT”"}</div><h1>{demo ? <>A little preview.<br /><span>A clearer path.</span></> : <>Know what it takes<br /><span>to connect.</span></>}</h1><p>{demo ? "Walk through a saved example, from the first question to a guide you can use. No API credits needed." : "Tell us the app and what your agent should do. Get a clear path through OAuth setup, approvals, and launch."}</p>
        {demo ? <div className={styles.demoPicker} data-demo-picker>{demoScenarios.map((s) => <button key={s.id} onClick={() => flow.update(chat!.id,(c) => demoTransport.select(c,s.id))}><ProviderIcon provider={s.provider.name} /><span><strong>{s.provider.name}</strong><small>{s.label}</small></span><ArrowUpRight size={17} /></button>)}</div> : <div className={styles.heroDetail}><span /><span>Start with a name, a website, or an idea.</span><span /></div>}
      </section> : <div className={styles.conversation}>
        {demo && <div className={styles.demoToolbar}><span><span className={styles.demoDot} />Saved example · no credits used</span><div>{chat?.phase !== "complete" && <button onClick={flow.openSavedGuide}>Open saved guide <ArrowUpRight size={14} /></button>}<button onClick={flow.restartDemo} title="Restart example" aria-label="Restart example"><RotateCcw size={15} /></button><button onClick={() => flow.demo()} title="Choose another example" aria-label="Choose another example"><Plus size={17} /></button></div></div>}
        {chat && <><SetupPosition chat={chat} /><Transcript flow={flow} chat={chat} /></>}
        <div ref={end} className={styles.scrollEnd} />
      </div>}
      <div className={styles.srOnly} role="status" aria-live="polite">{flow.pending ? "Working on your request." : chat?.phase === "complete" ? "Your guide and follow-up chat are ready." : chat ? `Setup stage: ${chat.phase}.` : "Loading conversation."}</div>
    </main>
    <div className={styles.composerDock} ref={composer}>
      {newResponse && <button className={styles.newResponse} onClick={() => { end.current?.scrollIntoView({ behavior: reduced.current || document.documentElement.dataset.input === "keyboard" ? "instant" : "smooth" }); setNewResponse(false); }}>New response<ArrowDown size={14} /></button>}
      {isEmpty && !demo && <div className={styles.starters}>{demoScenarios.map((s) => <button key={s.id} disabled={!flow.ready} onClick={() => { if (chat && !chat.draft.trim()) flow.update(chat.id,(c) => ({ ...c,draft:s.prompt })); focusComposer(); }}><ProviderIcon provider={s.provider.name} /><span>{s.provider.name === "GitHub" ? "Work with repositories" : s.provider.name === "Slack" ? "Summarize channels" : "Understand an inbox"}</span><ArrowUpRight size={13} /></button>)}</div>}
      <form className={styles.composer} onSubmit={send} aria-label="Conversation composer">{chat?.phase === "task" && !demo && <div className={styles.composerMode}><span>{taskInput ? "Your intended use" : "Question about this step"}</span><button type="button" onClick={() => { flow.toggleComposerMode(); focusComposer(); }}>{taskInput ? "Ask about this step" : "Back to description"}</button></div>}<label htmlFor="conversation-message" className={styles.srOnly}>Message composioauth</label><textarea ref={textarea} id="conversation-message" disabled={!flow.ready} rows={1} maxLength={taskInput ? 400 : chat?.phase === "entry" || chat?.phase === "confirm" ? 800 : 2000} placeholder={placeholder} aria-describedby="composer-hint" value={chat?.draft || ""} onChange={(e) => chat && flow.update(chat.id,(c) => ({ ...c, draft: e.target.value }))} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia("(pointer: fine)").matches) { e.preventDefault(); send(); } }} /><div className={styles.composerBottom}><span className={styles.composerContext}>{demo ? <><span className={styles.demoDot} />Demo · no credits used</> : chat?.profile ? <><ProviderIcon provider={chat.profile.provider.name} />{chat.profile.provider.name}<span className={styles.contextDivider} />Your OAuth app</> : <><Sparkles size={14} />Your next integration starts here</>}</span><button className={styles.send} type="submit" disabled={disabled || !canSend || Boolean(taskInput && (chat?.draft.length || 0) > 400)} aria-label={taskInput ? "Use description" : "Send message"}>{flow.pending ? <ActivityGlyph /> : taskInput ? <ArrowRight size={20} /> : <ArrowUp size={20} />}</button></div></form>
      <p id="composer-hint" className={styles.composerFootnote}>{flow.storageError || (!demo && !available ? reason : demo ? "Saved scenarios and replies. Switch to live for your own setup." : taskInput ? (chat && chat.draft.length > 400 ? "Keep your intended-use description within 400 characters. Your draft is preserved." : "Send your description to continue. This step uses no model credits.") : flow.pending ? "You can draft your next message while we work." : "Evidence-backed guidance. You stay in control of the next step.")}</p>
      {isEmpty && <a className={styles.repositoryLink} href="https://github.com/unabrijed/composoauth" target="_blank" rel="noopener noreferrer"><Github size={16} aria-hidden="true" /><span>View source on GitHub</span><ArrowUpRight size={14} aria-hidden="true" /><span className={styles.srOnly}> (opens in a new tab)</span></a>}
    </div>
    <dialog ref={dialog} className={styles.historyDialog} onCancel={(e) => { e.preventDefault(); setHistoryOpen(false); }} onClick={(e) => { if (e.target === dialog.current) { const r = dialog.current.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) setHistoryOpen(false); } }} aria-labelledby="history-title"><div className={styles.historyHead}><div><h2 id="history-title">Your conversations</h2><p>Saved in this browser</p></div><button className={styles.iconButton} onClick={() => setHistoryOpen(false)} aria-label="Close history"><X size={19} /></button></div><button className={styles.historyNew} onClick={() => { flow.newChat(chat?.mode || "live"); setHistoryOpen(false); }}><Plus size={18} />New conversation</button><div className={styles.historyList}>{flow.chats.map((c) => <div className={`${styles.historyRow} ${c.id === chat?.id ? styles.activeHistory : ""}`} key={c.id}><button aria-current={c.id === chat?.id} onClick={() => switchChat(c.id)}><MessageCircle size={16} /><span><strong>{c.title}</strong><small>{c.mode === "demo" ? "Demo · " : ""}{c.phase === "complete" ? "Guide ready" : c.operations.some((o) => o.status === "pending") ? "In progress" : "Draft"} · {new Date(c.updatedAt).toLocaleDateString(undefined,{month:"short",day:"numeric"})}</small></span></button><button className={styles.deleteChat} aria-label={`Delete ${c.title} from this browser`} onClick={() => void flow.remove(c.id)}><Trash2 size={14} /></button></div>)}</div><p className={styles.historyNote}>Deleting a chat removes local history. Existing guide links and submitted research remain available.</p><div className={styles.historyLinks}><Link href="/guides" onClick={() => setHistoryOpen(false)}>Guide library<ArrowUpRight size={14} /></Link><Link href="/method" onClick={() => setHistoryOpen(false)}>Method & evidence<ArrowUpRight size={14} /></Link></div></dialog>
  </div>;
}
