import { neon } from "@neondatabase/serverless";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { activeStatuses, type Run, type RunInput } from "./schema";
import { mockMode, positiveSetting, RUN_DURATION_MS } from "./config";
import { parseStoredGuide } from "./guide-schema";

export class LimitError extends Error {
  constructor(public code: string) { super(code); }
}
type StoredRun = Run & { ipHash: string };
const localFile = path.join(process.cwd(), ".local", "demo-runs.json");
let localLock: Promise<unknown> = Promise.resolve();
async function localTransaction<T>(fn: (rows: StoredRun[]) => T | Promise<T>): Promise<T> {
  const work = localLock.then(async () => {
    let rows: StoredRun[] = [];
    try { rows = JSON.parse(await readFile(localFile, "utf8")); } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    const result = await fn(rows);
    await mkdir(path.dirname(localFile), { recursive: true });
    await writeFile(localFile, JSON.stringify(rows));
    return result;
  });
  localLock = work.catch(() => undefined);
  return work;
}

function sqlClient() {
  if (!process.env.DATABASE_URL) throw new Error("Database is not configured.");
  return neon(process.env.DATABASE_URL, { fetchOptions: { signal: AbortSignal.timeout(10_000) } });
}

function fromRow(row: Record<string, unknown>): Run {
  return {
    id: row.id as string, input: row.input as RunInput, status: row.status as Run["status"],
    stageMessage: row.stage_message as string,
    createdAt: new Date(row.created_at as string).toISOString(), deadlineAt: new Date(row.deadline_at as string).toISOString(),
    guide: row.guide ? parseStoredGuide(row.guide) : null, candidates: row.candidates as Run["candidates"],
    error: row.error as string | null, discoveredSources: row.discovered_sources as Run["discoveredSources"],
    usage: row.usage as Run["usage"],
  };
}

function expireLocal(run: Run) {
  if (activeStatuses.includes(run.status) && Date.parse(run.deadlineAt) <= Date.now()) {
    run.status = "timed_out";
    run.stageMessage = "Research was interrupted. You can start a new attempt.";
    run.error = "The research deadline passed.";
  }
}

export async function reserveRun(input: RunInput, ipHash: string): Promise<{ run: Run; reused: boolean }> {
  const id = randomUUID();
  if (mockMode()) return localTransaction((rows) => {
    rows.forEach(expireLocal);
    const existing = rows.find((row) => row.input.idempotencyKey === input.idempotencyKey);
    if (existing) {
      if (JSON.stringify(existing.input) !== JSON.stringify(input)) throw new LimitError("idempotency_conflict");
      return { run: existing, reused: true };
    }
    const run: StoredRun = {
      id, input, ipHash, status: "queued", stageMessage: "Local fixture run queued.", createdAt: new Date().toISOString(),
      deadlineAt: new Date(Date.now() + RUN_DURATION_MS).toISOString(), guide: null, candidates: [], error: null, discoveredSources: [], usage: {},
    };
    rows.push(run);
    return { run, reused: false };
  });
  const sql = sqlClient();
  const rows = await sql`SELECT reserve_research_run(${id}::uuid, ${input.idempotencyKey}::uuid, ${ipHash}, ${JSON.stringify(input)}::jsonb,
    ${positiveSetting("DAILY_RUN_LIMIT", 30)}, ${positiveSetting("CONCURRENT_RUN_LIMIT", 2)}, ${positiveSetting("HOURLY_IP_LIMIT", 5)}) AS result`;
  const result = rows[0].result;
  if (result.error) throw new LimitError(result.error);
  return { run: fromRow(result.run), reused: result.reused };
}

export async function getRun(id: string): Promise<Run | null> {
  if (!/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(id)) return null;
  if (mockMode()) return localTransaction((rows) => {
    const run = rows.find((row) => row.id === id);
    if (run) expireLocal(run);
    return run ?? null;
  });
  if (!process.env.DATABASE_URL) return null;
  const sql = sqlClient();
  await sql`UPDATE research_runs SET status = 'timed_out', stage_message = 'Research was interrupted. You can start a new attempt.', error = 'The research deadline passed.'
    WHERE id = ${id}::uuid AND deadline_at <= now() AND status IN ('queued','researching','checking','formatting')`;
  const rows = await sql`SELECT * FROM research_runs WHERE id = ${id}::uuid`;
  return rows[0] ? fromRow(rows[0]) : null;
}

type RunPatch = Partial<Pick<Run, "status" | "stageMessage" | "guide" | "candidates" | "error" | "discoveredSources" | "usage">>;
export async function updateRun(id: string, patch: RunPatch): Promise<void> {
  if (mockMode()) return localTransaction((rows) => {
    const run = rows.find((row) => row.id === id);
    if (!run) return;
    expireLocal(run);
    if (activeStatuses.includes(run.status)) Object.assign(run, patch);
  });
  const sql = sqlClient();
  await sql`UPDATE research_runs SET
    status = COALESCE(${patch.status ?? null}, status),
    stage_message = COALESCE(${patch.stageMessage ?? null}, stage_message),
    guide = COALESCE(${patch.guide ? JSON.stringify(patch.guide) : null}::jsonb, guide),
    candidates = COALESCE(${patch.candidates ? JSON.stringify(patch.candidates) : null}::jsonb, candidates),
    error = COALESCE(${patch.error ?? null}, error),
    discovered_sources = COALESCE(${patch.discoveredSources ? JSON.stringify(patch.discoveredSources) : null}::jsonb, discovered_sources),
    usage = COALESCE(${patch.usage ? JSON.stringify(patch.usage) : null}::jsonb, usage)
    WHERE id = ${id}::uuid AND status IN ('queued','researching','checking','formatting') AND deadline_at > now()`;
}

export function publicRun(run: Run) {
  return {
    id: run.id, provider: run.input.provider, audience: run.input.audience, task: run.input.task,
    status: run.status, stageMessage: run.stageMessage, createdAt: run.createdAt, deadlineAt: run.deadlineAt,
    guide: run.guide, candidates: run.candidates, error: run.error, discoveredSources: run.discoveredSources,
  };
}
export type PublicRun = ReturnType<typeof publicRun>;
