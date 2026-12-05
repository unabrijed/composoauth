import { readFile } from "node:fs/promises";
import path from "node:path";
export async function GET() {
  const text = await readFile(path.join(process.cwd(), "docs/validation.md"), "utf8");
  return new Response(text, { headers: { "Content-Type": "text/plain; charset=utf-8", "X-Content-Type-Options": "nosniff" } });
}
