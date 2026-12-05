import { ChevronDown, ExternalLink, FileCheck2, CircleHelp } from "lucide-react";
import type { Guide } from "@/lib/schema";

export function Evidence({ guide, ids }: { guide: Guide; ids: string[] }) {
  const claims = ids.map((id) => guide.claims.find((claim) => claim.id === id)).filter((claim) => !!claim);
  if (!claims.length) return null;
  return <details className="evidence-details"><summary><FileCheck2 size={14} /> Evidence <span>{claims.length}</span><ChevronDown size={14} /></summary><div className="evidence-content">{claims.map((claim) => <div key={claim.id} className="claim"><div className="claim-label"><span className={`evidence-badge ${claim.status}`}>{claim.status === "uncertain" && <CircleHelp size={12} />}{claim.status}</span><span>{claim.check === "reviewed" ? "Source reviewed" : claim.check === "supported" ? "Source rechecked by agent" : claim.check === "unconfirmed" ? "Support not confirmed" : "Not separately rechecked"}</span></div><p>{claim.text}</p>{claim.conditions && <p className="claim-conditions">Applies when: {claim.conditions}</p>}{claim.observation && <p>Observation: {claim.observation}</p>}{claim.sourceIds.map((sourceId) => { const source = guide.sources.find((item) => item.id === sourceId); return source ? <a key={source.id} href={source.url} target="_blank" rel="noopener noreferrer">{source.title}<ExternalLink size={12} /></a> : null; })}</div>)}</div></details>;
}
