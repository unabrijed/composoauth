import { NextResponse } from "next/server";
import { getTurn, turnOwner, publicTurn } from "@/lib/conversation-store";

export const runtime = "nodejs";
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const owner = turnOwner(request);
  if (!owner) return NextResponse.json({ error: "Conversation credential required." }, { status: 401 });
  try {
    const turn = await getTurn((await params).id, owner);
    return NextResponse.json(turn ? publicTurn(turn) : { error: "Reply not found." }, { status: turn ? 200 : 404, headers: { "Cache-Control": "private, no-store" } });
  } catch { return NextResponse.json({ error: "Unable to reconnect to this reply. Try again." }, { status: 503 }); }
}
