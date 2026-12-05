import { NextResponse } from "next/server";
import { getPreparation, publicPreparation } from "@/lib/preparation-store";
export const dynamic = "force-dynamic";
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const job = await getPreparation((await params).id);
    if (!job || job.kind !== "context") return NextResponse.json({ error: "App context not found." }, { status: 404 });
    return NextResponse.json(publicPreparation(job), { headers: { "Cache-Control": "no-store" } });
  } catch { return NextResponse.json({ error: "Question preparation status is temporarily unavailable." }, { status: 503 }); }
}
