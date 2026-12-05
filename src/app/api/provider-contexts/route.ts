import { after, NextResponse } from "next/server";
import { z } from "zod";
import { basicContext } from "@/lib/context";
import { submissionGuard, readBody, requestIpHash, preparationError } from "@/lib/api-request";
import { getPreparation, reservePreparation, publicPreparation } from "@/lib/preparation-store";
import { executePreparation } from "@/lib/preparation";
export const runtime = "nodejs";
export const maxDuration = 90;
export async function POST(request: Request) {
  const rejected = submissionGuard(request); if (rejected) return rejected;
  let input;
  try { input = z.object({ discoveryId: z.string().uuid(), candidateId: z.string().max(50), idempotencyKey: z.string().uuid() }).parse(await readBody(request)); }
  catch { return NextResponse.json({ error: "Select and confirm an app first." }, { status: 400 }); }
  try {
    const discovery = await getPreparation(input.discoveryId);
    const provider = discovery?.kind === "discovery" && discovery.status === "complete" && discovery.result && "candidates" in discovery.result
      ? discovery.result.candidates.find((candidate) => candidate.id === input.candidateId) : null;
    if (!provider) return NextResponse.json({ error: "That app is not in this lookup. Search again and confirm a result." }, { status: 400 });
    const fallback = basicContext(provider, "Provider-specific questions could not be prepared. Your confirmed app is preserved; the full research will investigate your task.");
    const { job, reused } = await reservePreparation("context", { discoveryId: input.discoveryId, candidateId: input.candidateId, provider }, input.idempotencyKey, requestIpHash(request), fallback);
    if (!reused) after(() => executePreparation(job));
    return NextResponse.json({ ...publicPreparation(job), reused }, { status: 202 });
  } catch (error) { return preparationError(error); }
}
