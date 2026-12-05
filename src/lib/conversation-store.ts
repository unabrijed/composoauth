import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { neon } from "@neondatabase/serverless";
import { positiveSetting } from "./config";
import { LimitError } from "./store";
import { TurnRequestSchema, TurnResultSchema, type ConversationTurn, type TurnRequest, type PublicTurn } from "./conversation-schema";

function sql() {
  if (!process.env.DATABASE_URL) throw new Error("Database not configured");
  return neon(process.env.DATABASE_URL, { fetchOptions: { signal: AbortSignal.timeout(10_000) } });
}
export function turnOwner(request: Request): string | null {
  const token = request.headers.get("x-conversation-token");
  return token && /^[\da-f-]{36}\.[\da-f-]{36}$/i.test(token) ? createHash("sha256").update(token).digest("hex") : null;
}
function fromRow(row: Record<string, unknown>): ConversationTurn {
  return { id: row.id as string, status: row.status as ConversationTurn["status"], input: TurnRequestSchema.parse(row.input),
    result: row.result ? TurnResultSchema.parse(row.result) : null, error: row.error as string | null,
    deadlineAt: new Date(row.deadline_at as string).toISOString(), usage: row.usage as Record<string, unknown> };
}
export async function reserveTurn(input: TurnRequest, owner: string, ip: string) {
  const query = sql();
  const [row] = await query`SELECT reserve_conversation_turn(${randomUUID()}::uuid,${input.idempotencyKey}::uuid,${owner},${ip},${JSON.stringify(input)}::jsonb,
    ${positiveSetting("CHAT_DAILY_LIMIT",100)},${positiveSetting("CHAT_CONCURRENT_LIMIT",2)},${positiveSetting("CHAT_HOURLY_IP_LIMIT",20)}) AS result`;
  if (row.result.error) throw new LimitError(row.result.error);
  return { job: fromRow(row.result.job), reused: Boolean(row.result.reused) };
}
export async function getTurn(id: string, owner: string): Promise<ConversationTurn | null> {
  if (!z.string().uuid().safeParse(id).success) return null;
  const query = sql();
  await query`UPDATE conversation_turns SET status='failed', error='This reply was interrupted. Start an explicit new attempt to try again.'
    WHERE id=${id}::uuid AND owner_hash=${owner} AND deadline_at<=now() AND status IN ('queued','running')`;
  const rows = await query`SELECT id,input,status,result,error,deadline_at,usage FROM conversation_turns WHERE id=${id}::uuid AND owner_hash=${owner}`;
  return rows[0] ? fromRow(rows[0]) : null;
}
export async function saveTurn(id: string, patch: { status: ConversationTurn["status"]; result?: ConversationTurn["result"]; error?: string; usage?: Record<string, unknown> }) {
  const query = sql();
  await query`UPDATE conversation_turns SET status=${patch.status},result=COALESCE(${patch.result ? JSON.stringify(patch.result) : null}::jsonb,result),
    error=COALESCE(${patch.error || null},error),usage=COALESCE(${patch.usage ? JSON.stringify(patch.usage) : null}::jsonb,usage)
    WHERE id=${id}::uuid AND status IN ('queued','running') AND deadline_at>now()`;
}
export function publicTurn(turn: ConversationTurn): PublicTurn {
  return { id: turn.id, status: turn.status, result: turn.result, error: turn.error, deadlineAt: turn.deadlineAt };
}
