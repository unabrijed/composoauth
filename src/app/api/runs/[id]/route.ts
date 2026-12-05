import { NextResponse } from "next/server";
import { getRun, publicRun } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const run = await getRun(id);
    return NextResponse.json(run ? publicRun(run) : { error: "Guide not found." }, { status: run ? 200 : 404, headers: { "Cache-Control": "no-store" } });
  } catch { return NextResponse.json({ error: "Progress is temporarily unavailable. Your existing run has not been restarted." }, { status: 503 }); }
}
