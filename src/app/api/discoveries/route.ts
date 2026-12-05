import { after, NextResponse } from "next/server";
import { z } from "zod";
import { safePublicUrl } from "@/lib/schema";
import { normalizeQuery } from "@/data/providers";
import { submissionGuard, readBody, requestIpHash, preparationError } from "@/lib/api-request";
import { reservePreparation, publicPreparation } from "@/lib/preparation-store";
import { executePreparation } from "@/lib/preparation";

export const runtime = "nodejs";
export const maxDuration = 60;
export async function POST(request: Request) {
  const rejected = submissionGuard(request); if (rejected) return rejected;
  let input;
  try {
    input = z.object({ query: z.string().trim().min(2).max(800), idempotencyKey: z.string().uuid() }).parse(await readBody(request));
    input.query = normalizeQuery(input.query);
    if (!/\s/.test(input.query) && /^[a-z][a-z\d+.-]*:\/\//i.test(input.query) && !safePublicUrl(input.query)) throw new Error("Invalid website");
  } catch { return NextResponse.json({ error: "Describe an app and task, up to 800 characters." }, { status: 400 }); }
  try {
    const { job, reused } = await reservePreparation("discovery", { query: input.query }, input.idempotencyKey, requestIpHash(request));
    if (!reused) after(() => executePreparation(job));
    return NextResponse.json({ ...publicPreparation(job), reused }, { status: 202 });
  } catch (error) { return preparationError(error); }
}
