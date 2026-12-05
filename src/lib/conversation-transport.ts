import { z } from "zod";
import type { Conversation, Operation } from "./conversation-state";

const endpoints = { discovery: "/api/discoveries", context: "/api/provider-contexts", research: "/api/runs", turn: "/api/conversation-turns" };
export class TransportError extends Error { constructor(message: string, public status?: number) { super(message); } }

export function createLiveTransport(fetcher: typeof fetch = (input, init) => globalThis.fetch(input, init)) {
  async function request(chat: Conversation, op: Operation, poll: boolean): Promise<Record<string, unknown>> {
    if (chat.mode !== "live") throw new Error("Live transport cannot handle a saved demo");
    const url = `${endpoints[op.kind]}${poll ? `/${op.resourceId}` : ""}`;
    const headers: Record<string,string> = { "Content-Type": "application/json" };
    if (op.kind === "turn") headers["x-conversation-token"] = chat.credential;
    let response: Response;
    try { response = await fetcher(url, { method: poll ? "GET" : "POST", headers,
      ...(!poll ? { body: JSON.stringify({ ...op.body, idempotencyKey: op.key }) } : {}), signal: AbortSignal.timeout(15_000), cache: "no-store" }); }
    catch { throw new TransportError("Connection interrupted. Reconnect to the same request; your message is saved."); }
    const data = await response.json().catch(() => null);
    if (!response.ok) throw new TransportError(typeof data?.error === "string" ? data.error : "The service is unavailable. Reconnect to this request.", response.status);
    if (!z.string().uuid().safeParse(data?.id).success || (op.kind === "research" && !poll && data.url !== `/guides/${data.id}`)) throw new TransportError("The response was incomplete. Reconnect to the same request.");
    return data;
  }
  return { submit: (chat: Conversation, op: Operation) => request(chat, op, false), poll: (chat: Conversation, op: Operation) => request(chat, op, true) };
}
