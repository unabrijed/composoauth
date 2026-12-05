import { neon } from "@neondatabase/serverless";
import { randomUUID } from "node:crypto";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { mockMode, positiveSetting } from "./config";
import { LimitError } from "./store";
import type { Provider, ProviderContext } from "./context";

export type Preparation = {
  id: string; kind: "discovery" | "context"; input: { query?: string; discoveryId?: string; candidateId?: string; provider?: Provider };
  status: "queued" | "running" | "complete" | "partial" | "failed";
  result: { candidates: Provider[]; proposedTask?: string | null } | ProviderContext | null;
  fallback: ProviderContext | null; error: string | null; usage: Record<string, unknown>;
  createdAt: string; deadlineAt: string;
};
type Stored = Preparation & { key: string; ip: string };
const file = ".local/preparations.json";
let lock: Promise<unknown> = Promise.resolve();
function local<T>(fn: (rows: Stored[]) => T | Promise<T>): Promise<T> {
  const work = lock.then(async () => {
    let rows: Stored[] = [];
    try { rows = JSON.parse(await readFile(file, "utf8")); } catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
    rows.forEach((job) => {
      if (["queued", "running"].includes(job.status) && Date.parse(job.deadlineAt) <= Date.now()) {
        job.status = job.fallback ? "partial" : "failed"; job.result = job.fallback; job.error = "Preparation timed out. You can retry this lookup.";
      }
    });
    const result = await fn(rows);
    await mkdir(".local", { recursive: true }); await writeFile(file, JSON.stringify(rows)); return result;
  });
  lock = work.catch(() => undefined); return work;
}
function sql() {
  if (!process.env.DATABASE_URL) throw new Error("Database not configured");
  return neon(process.env.DATABASE_URL, { fetchOptions: { signal: AbortSignal.timeout(10_000) } });
}
function fromRow(row: Record<string, unknown>): Preparation {
  return { id: row.id as string, kind: row.kind as Preparation["kind"], input: row.input as Preparation["input"], status: row.status as Preparation["status"],
    result: row.result as Preparation["result"], fallback: row.fallback as Preparation["fallback"], error: row.error as string | null, usage: row.usage as Record<string, unknown>,
    createdAt: new Date(row.created_at as string).toISOString(), deadlineAt: new Date(row.deadline_at as string).toISOString() };
}
export async function reservePreparation(kind: Preparation["kind"], input: Preparation["input"], key: string, ip: string, fallback: ProviderContext | null = null) {
  const id = randomUUID(); const seconds = kind === "discovery" ? 30 : 60;
  if (mockMode()) return local((rows) => {
    const existing = rows.find((job) => job.key === key);
    if (existing) {
      if (existing.kind !== kind || JSON.stringify(existing.input) !== JSON.stringify(input)) throw new LimitError("idempotency_conflict");
      return { job: existing as Preparation, reused: true };
    }
    const job: Stored = { id, key, ip, kind, input, fallback, result: null, status: "queued", error: null, usage: {}, createdAt: new Date().toISOString(), deadlineAt: new Date(Date.now() + seconds * 1000).toISOString() };
    rows.push(job); return { job: job as Preparation, reused: false };
  });
  const query = sql();
  const [row] = await query`SELECT reserve_preparation(${id}::uuid,${key}::uuid,${kind},${ip},${JSON.stringify(input)}::jsonb,
    ${fallback ? JSON.stringify(fallback) : null}::jsonb,${seconds},${positiveSetting("PREPARATION_DAILY_LIMIT",60)},${positiveSetting("PREPARATION_CONCURRENT_LIMIT",2)},${positiveSetting("PREPARATION_HOURLY_IP_LIMIT",10)}) AS result`;
  if (row.result.error) throw new LimitError(row.result.error);
  return { job: fromRow(row.result.job), reused: row.result.reused as boolean };
}
export async function getPreparation(id: string): Promise<Preparation | null> {
  if (!/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(id)) return null;
  if (mockMode()) return local((rows) => rows.find((job) => job.id === id) ?? null);
  const query = sql();
  await query`UPDATE preparation_jobs SET status = CASE WHEN kind='context' THEN 'partial' ELSE 'failed' END,
    result=fallback,error='Preparation timed out. You can retry this lookup.' WHERE id=${id}::uuid AND deadline_at<=now() AND status IN ('queued','running')`;
  const rows = await query`SELECT id,kind,input,status,result,fallback,error,usage,created_at,deadline_at FROM preparation_jobs WHERE id=${id}::uuid`;
  return rows[0] ? fromRow(rows[0]) : null;
}
export async function savePreparation(id: string, patch: Pick<Preparation, "status"> & Partial<Pick<Preparation,"result"|"error"|"usage">>) {
  if (mockMode()) return local((rows) => { const job = rows.find((job) => job.id === id); if (job && ["queued", "running"].includes(job.status)) Object.assign(job, patch); });
  const query = sql();
  await query`UPDATE preparation_jobs SET status=${patch.status},result=COALESCE(${patch.result ? JSON.stringify(patch.result) : null}::jsonb,result),
    error=COALESCE(${patch.error ?? null},error),usage=COALESCE(${patch.usage ? JSON.stringify(patch.usage) : null}::jsonb,usage)
    WHERE id=${id}::uuid AND status IN ('queued','running') AND deadline_at>now()`;
}
export function publicPreparation(job: Preparation) {
  return { id: job.id, kind: job.kind, status: job.status, result: job.result, error: job.error, deadlineAt: job.deadlineAt };
}
export type PublicPreparation = ReturnType<typeof publicPreparation>;
