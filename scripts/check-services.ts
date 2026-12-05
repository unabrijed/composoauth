import OpenAI from "openai";
import { neon } from "@neondatabase/serverless";
import { formatDatabaseError, networkReason } from "../src/lib/database-diagnostics";

async function database() {
  if (!process.env.DATABASE_URL) return { ok: false, message: "Database: missing DATABASE_URL." };
  let stage = "connection";
  try {
    const sql = neon(process.env.DATABASE_URL, { fetchOptions: { signal: AbortSignal.timeout(10_000) } });
    await sql`SELECT 1 AS connected`;
    stage = "schema lookup (connection succeeded)";
    const [row] = await sql`SELECT to_regclass('public.research_runs') IS NOT NULL AS table_ready,
      to_regprocedure('public.reserve_research_run(uuid,uuid,text,jsonb,integer,integer,integer)') IS NOT NULL AS function_ready,
      to_regclass('public.preparation_jobs') IS NOT NULL AS preparation_ready,
      to_regprocedure('public.reserve_preparation(uuid,uuid,text,text,jsonb,jsonb,integer,integer,integer,integer)') IS NOT NULL AS preparation_function_ready,
      to_regclass('public.conversation_turns') IS NOT NULL AS conversation_ready,
      to_regprocedure('public.reserve_conversation_turn(uuid,uuid,text,text,jsonb,integer,integer,integer)') IS NOT NULL AS conversation_function_ready`;
    if (!row.table_ready || !row.function_ready || !row.preparation_ready || !row.preparation_function_ready || !row.conversation_ready || !row.conversation_function_ready) return { ok: false, message: "Database: connected, but the migration is missing. Run yarn db:migrate." };
    // Read-only check of the columns used by the app; never creates a research reservation.
    await sql`SELECT id, idempotency_key, ip_hash, input, status, stage_message, created_at, deadline_at, guide, candidates, error, discovered_sources, usage FROM research_runs LIMIT 0`;
    await sql`SELECT id,idempotency_key,owner_hash,ip_hash,input,status,result,error,usage,created_at,deadline_at FROM conversation_turns LIMIT 0`;
    return { ok: true, message: "Database: connected and the required schema is present." };
  } catch (error) { return { ok: false, message: `Database ${stage}: ${formatDatabaseError(error)}` }; }
}

async function model() {
  if (!process.env.OPENAI_API_KEY) return { ok: false, message: "OpenAI: missing OPENAI_API_KEY." };
  try {
    const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY, timeout: 10_000, maxRetries: 0 });
    await client.models.retrieve(process.env.OPENAI_MODEL || "gpt-5.4-mini");
    return { ok: true, message: "OpenAI: authentication and model lookup succeeded. Generation, credits and web-search compatibility still need a live smoke test." };
  } catch (error) {
    const network = networkReason(error);
    if (network) return { ok: false, message: `OpenAI: ${network}` };
    const status = error instanceof OpenAI.APIError && typeof error.status === "number" ? ` (HTTP ${error.status})` : "";
    return { ok: false, message: `OpenAI: model lookup failed${status}. Check the API key and model access.` };
  }
}

async function main() {
  const databaseOnly = process.argv.includes("--database-only");
  console.log(databaseOnly ? "Read-only database check. Credentials and upstream response bodies stay private." : "Read-only service checks. No research run or model generation is started.");
  const checks = await Promise.allSettled(databaseOnly ? [database()] : [database(), model()]);
  for (const check of checks) {
    const result = check.status === "fulfilled" ? check.value : { ok: false, message: "A service check could not finish." };
    console.log(result.message);
    if (!result.ok) process.exitCode = 1;
  }
  if (!databaseOnly && !process.env.RATE_LIMIT_SALT) { console.log("Rate limiting: missing RATE_LIMIT_SALT."); process.exitCode = 1; }
  if (!databaseOnly && process.env.GENERATION_ENABLED === "false") { console.log("Generation is paused. Set GENERATION_ENABLED=true before the live demo."); process.exitCode = 1; }
}
void main();
