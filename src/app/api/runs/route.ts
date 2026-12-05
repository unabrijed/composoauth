import { after, NextResponse } from "next/server";
import type { RunInput } from "@/lib/schema";
import { StartGuideSchema, ProviderContextSchema, freezeScenario, runInputForScenario } from "@/lib/context";
import { getPreparation } from "@/lib/preparation-store";
import { LimitError, reserveRun } from "@/lib/store";
import { executeResearch } from "@/lib/research";
import { submissionGuard, readBody, requestIpHash } from "@/lib/api-request";

export const runtime = "nodejs";
export const maxDuration = 300;
const messages: Record<string, string> = {
  daily_limit: "Today's research allowance has been reached. Existing guides are still available.",
  concurrency_limit: "The research slots are currently full. Please try again in a few minutes.",
  hourly_limit: "You've reached the hourly research allowance. Please try again later.",
  idempotency_conflict: "This submission was already used for a different request. Start a new attempt.",
};
export async function POST(request: Request) {
  const rejected = submissionGuard(request); if (rejected) return rejected;
  let details;
  try {
    details = StartGuideSchema.parse(await readBody(request));
  } catch { return NextResponse.json({ error: "Confirm an app, choose whose accounts will connect, and describe your use case." }, { status: 400 }); }
  try {
    const preparation = await getPreparation(details.contextId);
    if (!preparation || preparation.kind !== "context" || !["complete", "partial"].includes(preparation.status) || !preparation.result) {
      return NextResponse.json({ error: "The app's questions are not ready. Return to your use case and try again." }, { status: 400 });
    }
    let input: RunInput;
    try { input = runInputForScenario(freezeScenario(details.contextId, ProviderContextSchema.parse(preparation.result), details), details.idempotencyKey); }
    catch (error) { return NextResponse.json({ error: error instanceof Error && !('issues' in error) ? error.message : "Your app context changed. Review the questions and try again." }, { status: 400 }); }
    const { run, reused } = await reserveRun(input, requestIpHash(request));
    if (!reused) after(() => executeResearch(run));
    return NextResponse.json({ id: run.id, url: `/guides/${run.id}`, reused }, { status: 202 });
  } catch (error) {
    if (error instanceof LimitError) return NextResponse.json({ error: messages[error.code] || "Research is temporarily unavailable." }, { status: error.code === "idempotency_conflict" ? 409 : 429, headers: { "Retry-After": "60" } });
    console.error("Could not reserve research run", { category: "storage_unavailable" });
    return NextResponse.json({ error: "We could not confirm the research reservation. Retry this submission to reconnect without creating a duplicate run." }, { status: 503 });
  }
}
