import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getCuratedGuide } from "@/data/guides";
import { GuideView } from "@/components/guide-view";
import { RunProgress } from "@/components/run-progress";
import { getRun, publicRun } from "@/lib/store";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const curated = getCuratedGuide(id);
  return { title: curated ? `${curated.provider} OAuth setup guide` : "OAuth research guide", robots: curated ? undefined : { index: false, follow: false } };
}
export default async function GuidePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const curated = getCuratedGuide(id);
  if (curated) return <GuideView guide={curated} />;
  const run = await getRun(id);
  if (!run) notFound();
  return <RunProgress key={run.id} initial={publicRun(run)} />;
}
