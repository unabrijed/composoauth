import { after, NextResponse } from "next/server";
import { submissionGuard, readBody, requestIpHash } from "@/lib/api-request";
import { TurnRequestSchema } from "@/lib/conversation-schema";
import { reserveTurn, turnOwner, publicTurn, getTurn } from "@/lib/conversation-store";
import { executeTurn, loadTurnEvidence, TurnEvidenceError } from "@/lib/conversation-research";
import { LimitError } from "@/lib/store";

export const runtime = "nodejs";
export const maxDuration = 90;
export async function POST(request: Request) {
  const rejected = submissionGuard(request); if (rejected) return rejected;
  const owner = turnOwner(request);
  if (!owner) return NextResponse.json({ error: "This conversation credential is missing. Start a new chat." }, { status: 401 });
  let input;
  try { input = TurnRequestSchema.parse(await readBody(request)); }
  catch { return NextResponse.json({ error: "Keep your message under 2,000 characters and use a confirmed app or guide." }, { status: 400 }); }
  try {
    await loadTurnEvidence(input);
    if ((await Promise.all(input.previousTurnIds.map((id) => getTurn(id, owner)))).some((turn) => !turn)) return NextResponse.json({ error: "A previous reply is unavailable in this conversation." }, { status: 400 });
    const { job, reused } = await reserveTurn(input, owner, requestIpHash(request));
    if (!reused) after(() => executeTurn(job, owner));
    return NextResponse.json({ ...publicTurn(job), reused }, { status: 202, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof TurnEvidenceError) return NextResponse.json({ error: error.message }, { status: 400 });
    if (error instanceof LimitError) return NextResponse.json({ error: error.code === "idempotency_conflict" ? "This request was already used for different details." : "The chat allowance is currently reached. Your guides and saved demo remain available." }, { status: error.code === "idempotency_conflict" ? 409 : 429 });
    return NextResponse.json({ error: "The reply could not be reserved. Check the latest database migration, then reconnect with this same submission." }, { status: 503 });
  }
}
