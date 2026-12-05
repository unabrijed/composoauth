import { createHmac } from "node:crypto";
import { NextResponse } from "next/server";
import { generationConfig, mockMode } from "./config";
import { isSameOriginSubmission } from "./request-origin";
import { LimitError } from "./store";

export function submissionGuard(request: Request) {
  if (!isSameOriginSubmission(request)) return NextResponse.json({ error: "Cross-origin submissions are not allowed." }, { status: 403 });
  const config = generationConfig();
  if (!config.available) return NextResponse.json({ error: config.reason }, { status: 503 });
  return null;
}
export function requestIpHash(request: Request) {
  const ip = process.env.VERCEL ? request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() || "unknown" : "local";
  return createHmac("sha256", process.env.RATE_LIMIT_SALT || (mockMode() ? "local-fixture" : "")).update(ip).digest("hex");
}
export async function readBody(request: Request) {
  if (Number(request.headers.get("content-length") || 0) > 8192) throw new Error("Submission too large");
  const reader = request.body?.getReader(); if (!reader) throw new Error("Missing submission");
  const chunks: Uint8Array[] = []; let size = 0;
  while (true) { const { value, done } = await reader.read(); if (done) break; size += value.length;
    if (size > 8192) { await reader.cancel(); throw new Error("Submission too large"); } chunks.push(value); }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}
export function preparationError(error: unknown) {
  if (error instanceof LimitError) {
    const messages: Record<string, string> = { daily_limit: "Today's app-lookup allowance has been reached.", hourly_limit: "The hourly app-lookup allowance has been reached. Please try later.", concurrency_limit: "App lookups are busy. Please try again shortly.", idempotency_conflict: "This submission was already used for different details. Start a new attempt." };
    return NextResponse.json({ error: messages[error.code] || "Preparation is temporarily unavailable." }, { status: error.code === "idempotency_conflict" ? 409 : 429 });
  }
  return NextResponse.json({ error: "We could not save this lookup. Check the database migration, then retry to reconnect to the same submission." }, { status: 503 });
}
