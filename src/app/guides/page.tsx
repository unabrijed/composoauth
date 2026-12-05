import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { curatedGuides } from "@/data/guides";
import { ProviderIcon } from "@/components/brand";
import { VerdictLabels } from "@/lib/schema";

export const metadata = { title: "Guide library" };
export default function GuideLibrary() {
  return <main id="main" className="home-page"><section className="library-section" id="library"><span className="eyebrow">THE GUIDE LIBRARY</span><h1>Three apps. Three different journeys.</h1><p className="section-description">Reviewed examples for a specific setup. Start a conversation to investigate your own.</p><div className="guide-cards">{curatedGuides.map((guide) => <Link href={`/guides/${guide.id}`} key={guide.id} className="guide-card"><ProviderIcon provider={guide.provider} /><h2>{guide.provider}</h2><p>{guide.summary}</p><span className={`verdict-label ${guide.verdict}`}>{VerdictLabels[guide.verdict]}</span><div className="card-footer"><span>{guide.sources.length} sources · checked {guide.checkedAt}</span><ArrowUpRight size={18} /></div></Link>)}</div><Link href="/" className="button secondary">Research another app</Link></section></main>;
}
