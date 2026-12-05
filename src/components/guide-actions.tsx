"use client";
import { useState } from "react";
import { Check, Clipboard, Share2, Download } from "lucide-react";
import { agentBrief } from "@/lib/agent-brief";
import type { AnyGuide } from "@/lib/guide-schema";

export function GuideActions({ guide, sharePath = `/guides/${guide.id}` }: { guide: AnyGuide; sharePath?: string }) {
  const canonicalUrl = () => new URL(sharePath, window.location.origin).href;
  const [copied, setCopied] = useState<"link" | "agent" | null>(null);
  const [error, setError] = useState<"link" | "agent" | null>(null);
  async function copy(kind: "link" | "agent") {
    try {
      await navigator.clipboard.writeText(kind === "link" ? canonicalUrl() : agentBrief(guide, canonicalUrl()));
      setCopied(kind); setError(null); setTimeout(() => setCopied(null), 2500);
    } catch { setError(kind); }
  }
  function download() {
    const url = URL.createObjectURL(new Blob([agentBrief(guide, canonicalUrl())], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a"); link.href = url; link.download = `${guide.id}-agent-brief.txt`; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <div className="guide-action-group"><span className="sr-only" role="status" aria-live="polite">{copied === "link" ? "Guide link copied." : copied === "agent" ? "Agent prompt copied." : ""}</span><div><button className="button secondary" style={{ minWidth: 126 }} onClick={() => copy("link")}>{copied === "link" ? <Check size={16} /> : <Share2 size={16} />}{copied === "link" ? "Link copied" : "Share guide"}</button><button className="button secondary" style={{ minWidth: 166 }} onClick={() => copy("agent")}>{copied === "agent" ? <Check size={16} /> : <Clipboard size={16} />}{copied === "agent" ? "Prompt copied" : "Copy for my agent"}</button></div>
    {error === "link" && <p role="status">Open the permanent guide link to share it: <a href={sharePath}>{sharePath}</a></p>}
    {error === "agent" && <p role="status">Clipboard access is unavailable. <button className="text-button" onClick={download}><Download size={14} />Download agent brief</button></p>}
  </div>;
}
