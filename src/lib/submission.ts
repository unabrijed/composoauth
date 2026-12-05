import { z } from "zod";
import type { Audience } from "./schema";
import type { Answers } from "./context";

const storageKey = "oauth-launchpad:pending-submission";
const PendingSchema = z.object({ fingerprint: z.string(), key: z.string().uuid() });
type Storage = Pick<globalThis.Storage, "getItem" | "setItem" | "removeItem">;
type Details = { provider: string; task: string; audience: Audience } | (Answers & { contextId: string; researchFocus?: string });

// Kept for this tab's lifetime so a lost response followed by refresh reuses the reservation.
export class SubmissionClient {
  private pending: z.infer<typeof PendingSchema> | null = null;
  // Browser fetch must keep its global receiver when invoked through this client.
  constructor(private storage?: Storage, private fetcher: typeof fetch = (input, init) => globalThis.fetch(input, init)) {}

  private clear() {
    this.pending = null;
    try { this.storage?.removeItem(storageKey); } catch { /* Storage can be disabled. */ }
  }

  async submit(details: Details): Promise<string> {
    const input = "contextId" in details
      ? { contextId: details.contextId, task: details.task.trim(), audience: details.audience,
        actions: [...new Set(details.actions)].sort(), answers: [...details.answers].sort((a,b) => a.questionId.localeCompare(b.questionId)), ...(details.researchFocus ? { researchFocus: details.researchFocus.trim() } : {}) }
      : { provider: details.provider.trim(), task: details.task.trim(), audience: details.audience };
    const fingerprint = JSON.stringify(input);
    if (!this.pending) {
      try { this.pending = PendingSchema.parse(JSON.parse(this.storage?.getItem(storageKey) || "null")); }
      catch { /* A new or storage-disabled tab starts with an in-memory reservation key. */ }
    }
    if (this.pending?.fingerprint !== fingerprint) this.pending = { fingerprint, key: crypto.randomUUID() };
    try { this.storage?.setItem(storageKey, JSON.stringify(this.pending)); } catch { /* In-memory retry still works. */ }
    let response: Response;
    try {
      response = await this.fetcher("/api/runs", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...input, idempotencyKey: this.pending.key }), signal: AbortSignal.timeout(15_000) });
    } catch {
      throw new Error("The connection was interrupted. Try again to reconnect to the same submission.");
    }
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      // A 5xx may arrive after the database committed. Retain its key; retry must not spend again.
      if (response.status >= 400 && response.status < 500) this.clear();
      throw new Error(typeof data?.error === "string" ? data.error : "Research is temporarily unavailable. Retry to reconnect to this submission.");
    }
    const id = z.string().uuid().safeParse(data?.id);
    if (!id.success || data.url !== `/guides/${id.data}`) {
      throw new Error("The server returned an incomplete response. Retry to reconnect to this submission.");
    }
    this.clear();
    return data.url;
  }
}

export class PreparationClient {
  private pending = new Map<string, z.infer<typeof PendingSchema>>();
  constructor(private storage?: Storage, private fetcher: typeof fetch = (input, init) => globalThis.fetch(input, init)) {}
  forget(endpoint: string) { this.pending.delete(endpoint); try { this.storage?.removeItem(`${storageKey}:${endpoint}`); } catch {} }
  async submit(endpoint: "/api/discoveries" | "/api/provider-contexts", input: Record<string, string>) {
    const fingerprint = JSON.stringify(Object.entries(input).sort(([a], [b]) => a.localeCompare(b)));
    const key = `${storageKey}:${endpoint}`;
    let pending = this.pending.get(endpoint);
    if (!pending) { try { pending = PendingSchema.parse(JSON.parse(this.storage?.getItem(key) || "null")); } catch {} }
    if (!pending || pending.fingerprint !== fingerprint) pending = { fingerprint, key: crypto.randomUUID() };
    this.pending.set(endpoint, pending); try { this.storage?.setItem(key, JSON.stringify(pending)); } catch {}
    let response: Response;
    try { response = await this.fetcher(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...input, idempotencyKey: pending.key }), signal: AbortSignal.timeout(15_000) }); }
    catch { throw new Error("The connection was interrupted. Retry to reconnect to this lookup."); }
    const body = await response.json().catch(() => null);
    if (!response.ok) {
      if (response.status >= 400 && response.status < 500) this.forget(endpoint);
      throw new Error(typeof body?.error === "string" ? body.error : "Lookup unavailable. Retry to reconnect.");
    }
    if (!z.string().uuid().safeParse(body?.id).success) throw new Error("The lookup response was incomplete. Retry to reconnect.");
    return body;
  }
}
