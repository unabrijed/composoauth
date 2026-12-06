"use client";
import { retainSetupPrompt } from "@/lib/conversation-prompts";
import { useCallback, useEffect, useRef, useState } from "react";
import { freezeScenario } from "@/lib/context";
import { type Audience } from "@/lib/schema";
import { applyResource, newConversation, message, currentGuide, pendingOperation, questionPhase, replaceOperation, decisionMessage, confirmTask, confirmAudience, confirmAnswer, confirmProposal, switchComposerMode, editSetup, type Conversation, type Operation } from "@/lib/conversation-state";
import { loadHistory, saveConversation, deleteConversation, activeConversation } from "@/lib/conversation-history";
import { createLiveTransport, TransportError } from "@/lib/conversation-transport";
import { demoTransport, demoScenarios, demoQuestions, confirmDemoAssumption, completeDemo } from "@/data/demo-conversations";

type Initial = { provider: string; task: string; audience?: Audience };
export function useConversation(initial: Initial) {
  const [chats, setChats] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState("");
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState("");
  const records = useRef(new Map<string,Conversation>());
  const writes = useRef(new Map<string,Promise<boolean>>());
  const inFlight = useRef(new Set<string>());
  const lastLive = useRef<string | null>(null);
  const currentId = useRef("");
  const live = useRef(createLiveTransport());
  const publish = useCallback(() => setChats([...records.current.values()].sort((a,b) => b.updatedAt.localeCompare(a.updatedAt))), []);
  const persist = useCallback((chat: Conversation) => {
    const job = (writes.current.get(chat.id) || Promise.resolve(true)).then(async () => {
      try { await saveConversation(chat); return true; }
      catch { setStorageError("Browser history could not be saved. Saved guides and demo still work; enable browser storage before starting a new live request."); return false; }
    });
    writes.current.set(chat.id, job); return job;
  }, []);
  const update = useCallback((id: string, change: (chat: Conversation) => Conversation) => {
    const previous = records.current.get(id); if (!previous) return;
    const next = { ...retainSetupPrompt(previous, change(previous)), updatedAt: new Date().toISOString() };
    records.current.set(id, next); publish(); void persist(next); return next;
  }, [persist, publish]);
  const activate = useCallback((id: string) => {
    const record = records.current.get(id); if (!record) return;
    const previous = records.current.get(currentId.current);
    if (previous && previous.id !== id) { const saved = { ...previous, scrollY: window.scrollY }; records.current.set(previous.id, saved); void persist(saved); }
    currentId.current = id;
    if (record.mode === "live") lastLive.current = id;
    setActiveId(id); void activeConversation(id).catch(() => undefined);
  }, [persist]);
  const add = useCallback((chat: Conversation) => {
    records.current.set(chat.id, chat); publish(); void persist(chat); activate(chat.id); return chat;
  }, [activate, persist, publish]);
  useEffect(() => {
    let mounted = true;
    async function restore() {
      let restored: Conversation[] = []; let active: string | undefined;
      try { [restored, active] = await Promise.all([loadHistory(), activeConversation()]); }
      catch { setStorageError("History is unavailable in this browser. The saved demo still works."); }
      if (!mounted) return;
      restored.forEach((chat) => records.current.set(chat.id, chat));
      if (initial.provider) {
        const chat = newConversation(); chat.draft = `${initial.provider}${initial.task ? ` — ${initial.task}` : ""}`.slice(0,800);
        chat.selection = { ...chat.selection, task: initial.task, audience: initial.audience || "unsure" }; chat.audienceChosen = Boolean(initial.audience); add(chat);
        // Consume the entry shortcut once. Reload resumes this chat instead of creating another.
        window.history.replaceState(window.history.state, "", "/");
      } else if (restored.length) { publish(); activate(active && records.current.has(active) ? active : restored[0].id); }
      else {
        const chat = newConversation();
        // Carry the previous wizard's text forward without automatically resubmitting a job.
        try { const old = JSON.parse(sessionStorage.getItem("oauth-launchpad:setup-draft-v2") || "null"); if (old?.version === 2 && typeof old.query === "string") chat.draft = old.query.slice(0,800); } catch {}
        add(chat);
      }
      setReady(true);
    }
    void restore(); return () => { mounted = false; };
  }, [activate, add, initial.audience, initial.provider, initial.task, publish]);

  const acceptResource = useCallback((chatId: string, opId: string, data: Record<string, unknown>) => {
    update(chatId, (chat) => applyResource(chat, opId, data));
  }, [update]);

  const submitOperation = useCallback(async (chatId: string, opId: string) => {
    const chat = records.current.get(chatId); const op = chat?.operations.find((o) => o.id === opId);
    if (!chat || !op || chat.mode !== "live" || op.status !== "pending" || inFlight.current.has(opId)) return;
    inFlight.current.add(opId);
    try {
      if (!await persist(chat)) { update(chatId, (c) => replaceOperation(c, opId, { error: "Enable browser storage, then reconnect to this submission." })); return; }
      acceptResource(chatId, opId, await live.current.submit(chat, op));
    } catch (error) {
      const terminal = error instanceof TransportError && error.status !== undefined && error.status >= 400 && error.status < 500;
      update(chatId, (c) => ({ ...replaceOperation(c, opId, { status: terminal ? "failed" : "pending", error: error instanceof Error ? error.message : "Unable to submit. Reconnect to this request." }), phase: terminal && op.kind === "research" ? "review" : c.phase }));
    } finally { inFlight.current.delete(opId); }
  }, [acceptResource, persist, update]);

  const begin = useCallback(async (id: string, kind: Operation["kind"], body: Record<string,unknown>, transform?: (chat: Conversation) => Conversation) => {
    const chat = records.current.get(id); if (!chat || chat.mode !== "live" || pendingOperation(chat)) return;
    const op: Operation = { id: crypto.randomUUID(), key: crypto.randomUUID(), kind, body, status: "pending", createdAt: new Date().toISOString() };
    update(id, (c) => ({ ...(transform ? transform(c) : c), operations: [...c.operations, op] }));
    await submitOperation(id, op.id);
  }, [submitOperation, update]);

  const active = chats.find((c) => c.id === activeId);
  const pending = active ? pendingOperation(active) : undefined;
  useEffect(() => {
    if (!active || active.mode !== "live" || !pending?.resourceId || pending.error) return;
    const chatId = active.id, opId = pending.id;
    let stopped = false, failures = 0; let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      const chat = records.current.get(chatId); const op = chat?.operations.find((o) => o.id === opId);
      if (!chat || !op || op.status !== "pending" || stopped) return;
      try { const data = await live.current.poll(chat, op); if (!stopped) acceptResource(chatId, opId, data); failures = 0; }
      catch (error) {
        failures++;
        if (!stopped && failures >= 3) update(chatId, (c) => replaceOperation(c, opId, { error: error instanceof Error ? error.message : "Connection interrupted. Reconnect to this request." }));
      }
      if (!stopped && failures < 3) timer = setTimeout(poll, Math.min(2000 * (failures + 1), 8000));
    }
    timer = setTimeout(poll, 250);
    return () => { stopped = true; clearTimeout(timer); };
  }, [active?.id, active?.mode, pending?.id, pending?.resourceId, pending?.error, acceptResource, update]);

  useEffect(() => {
    if (active?.mode !== "demo" || active.phase !== "researching" || !active.demoId) return;
    const id = active.id, demoId = active.demoId;
    const timer = setTimeout(() => update(id, (chat) => chat.demoId === demoId ? completeDemo(chat) : chat), 2200);
    return () => clearTimeout(timer);
  }, [active?.id, active?.mode, active?.phase, active?.demoId, update]);

  function newChat(mode: Conversation["mode"] = "live", draft = "") { const chat = newConversation(mode); chat.draft = draft; return add(chat); }
  function demo(id?: string) { const chat = newChat("demo"); if (id) update(chat.id, (c) => demoTransport.select(c, id)); }
  function exitDemo() { if (lastLive.current && records.current.has(lastLive.current)) activate(lastLive.current); else { const previous = chats.find((c) => c.mode === "live"); previous ? activate(previous.id) : newChat(); } }
  async function remove(id: string) {
    await writes.current.get(id); await deleteConversation(id).catch(() => setStorageError("This conversation could not be removed from browser history."));
    records.current.delete(id); publish(); if (activeId === id) { const next = records.current.values().next().value as Conversation | undefined; next ? activate(next.id) : newChat(); }
  }
  async function send() {
    const chat = records.current.get(activeId); const text = chat?.draft.trim(); if (!chat || pendingOperation(chat)) return;
    if (chat.mode === "live" && chat.phase === "task" && chat.composerMode !== "question") { update(chat.id, confirmTask); return; }
    if (!text) return;
    if (chat.mode === "demo") {
      if (chat.phase === "entry") {
        const selected = demoScenarios.find((s) => text.toLowerCase().includes(s.provider.name.toLowerCase()));
        if (selected) { update(chat.id, (c) => demoTransport.select(c, selected.id, "confirm", text)); return; }
      }
      const answer = chat.demoId && chat.phase === "complete" ? demoTransport.answer(chat.demoId, text) : null;
      update(chat.id, (c) => ({ ...c, draft: "", messages: [...c.messages, message("user", text), answer ? message("assistant", "", { result: answer, guideId: c.demoId! }) : message("assistant", `This demo uses saved examples. Use the choices in this flow${chat.phase === "complete" ? `, or try “${demoQuestions[0]}”` : ""}. Switch to live for a different request.`)] })); return;
    }
    if (chat.phase === "entry") {
      if (text.length > 800) return;
      await begin(chat.id, "discovery", { query: text }, (c) => ({ ...c, draft: "", messages: [...c.messages, message("user", text)] })); return;
    }
    if (chat.phase === "confirm") {
      // Identity is explicitly confirmed by the card; text can clarify the lookup without changing it silently.
      await begin(chat.id, "discovery", { query: text.slice(0,800) }, (c) => ({ ...c, draft: "", messages: [...c.messages, message("user", text)] })); return;
    }
    if (!chat.profile || chat.phase === "researching") return;
    const guide = currentGuide(chat);
    await begin(chat.id, "turn", { message: text, contextId: chat.contextId, guideId: guide?.id || null, phase: chat.phase,
      selection: chat.selection, previousTurnIds: chat.operations.filter((op) => op.kind === "turn" && op.status === "complete" && op.resourceId).slice(-4).map((op) => op.resourceId) },
      (c) => ({ ...c, draft: "", messages: [...c.messages, message("user", text)] }));
  }
  async function confirmApp() {
    const chat = records.current.get(activeId); const candidate = chat?.discovery?.candidates.find((c) => c.id === chat.candidateId);
    if (!chat || !candidate || chat.phase !== "confirm" || pendingOperation(chat)) return;
    if (chat.mode === "demo") { update(chat.id, (c) => ({ ...c, phase: "task", composerMode: "task", messages: [...c.messages, decisionMessage("App confirmed", [{ label: "App", value: `${candidate.name} · ${new URL(candidate.website).hostname}` }], true)] })); return; }
    await begin(chat.id, "context", { discoveryId: chat.discovery!.id, candidateId: candidate.id }, (c) => ({ ...c, title: candidate.name, messages: [...c.messages, decisionMessage("App confirmed", [{ label: "App", value: `${candidate.name} · ${new URL(candidate.website).hostname}` }])] }));
  }
  function continueTask() { update(activeId, confirmTask); }
  function chooseAudience(audience: Audience) { update(activeId, (c) => confirmAudience(c, audience)); }
  function chooseAnswer(questionId: string, optionId: string) { update(activeId, (c) => confirmAnswer(c, questionId, optionId)); }
  function demoAssumption() { update(activeId, confirmDemoAssumption); }
  function toggleComposerMode() { update(activeId, switchComposerMode); }
  function edit() { update(activeId, editSetup); }
  function showSavedGuide() { update(activeId, completeDemo); }
  function restartDemo() { if (active?.demoId) demo(active.demoId); }
  function openSavedGuide() {
    if (!active?.demoId) return;
    add(demoTransport.select(newConversation("demo"), active.demoId, "complete"));
  }
  async function research() {
    const chat = records.current.get(activeId); if (!chat || chat.phase !== "review" || !chat.profile || !chat.audienceChosen || pendingOperation(chat)) return;
    if (chat.mode === "demo") { update(chat.id, (c) => ({ ...c, phase: "researching", messages: [...c.messages, message("user", "Show the saved guide for this confirmed example.")] })); return; }
    if (!chat.contextId) {
      newChat("live", `${chat.profile.provider.website} — ${chat.selection.task}`.slice(0,800)); return;
    }
    try { freezeScenario(chat.contextId, chat.profile, chat.selection); }
    catch (error) { update(chat.id, (c) => ({ ...c, messages: [...c.messages, message("assistant", error instanceof Error ? error.message : "Review your setup first.")], phase: questionPhase(c) })); return; }
    await begin(chat.id, "research", { contextId: chat.contextId, ...chat.selection, ...(chat.researchFocus ? { researchFocus: chat.researchFocus } : {}) }, (c) => ({ ...c, phase: "researching", messages: [...c.messages, message("user", c.researchFocus ? `Research this question for my confirmed setup: ${c.researchFocus}` : "Research this confirmed setup.")] }));
  }
  function applyProposal(messageId: string) { update(activeId, (c) => confirmProposal(c, messageId)); }
  function freshResearch(focus: string) {
    const chat = records.current.get(activeId); if (!chat || chat.mode === "demo") return;
    update(activeId, (c) => ({ ...c, researchFocus: focus.slice(0,800), phase: c.contextId ? "review" : "task" }));
  }
  function reconnect(opId: string) {
    const chat = records.current.get(activeId); const op = chat?.operations.find((o) => o.id === opId); if (!chat || !op) return;
    if (op.resourceId && op.status === "pending") update(chat.id, (c) => replaceOperation(c, op.id, { error: undefined }));
    else if (op.status === "pending") { update(chat.id, (c) => replaceOperation(c, op.id, { error: undefined })); void submitOperation(chat.id, op.id); }
    else void begin(chat.id, op.kind, op.body, (c) => ({ ...c, phase: op.kind === "research" ? "researching" : c.phase }));
  }
  return { chats, active, ready, storageError, pending, update, activate, newChat, demo, exitDemo, remove, send, confirmApp, continueTask, chooseAudience, chooseAnswer, research, applyProposal, freshResearch, reconnect, demoAssumption, toggleComposerMode, edit, showSavedGuide, restartDemo, openSavedGuide };
}
