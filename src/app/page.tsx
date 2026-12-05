import { ConversationWorkspace } from "@/components/conversation";
import { generationConfig } from "@/lib/config";
import { AudienceSchema } from "@/lib/schema";

export const dynamic = "force-dynamic";
export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const initial = { provider: typeof params.provider === "string" ? params.provider.slice(0,200) : "",
    task: typeof params.task === "string" ? params.task.slice(0,400) : "",
    audience: AudienceSchema.safeParse(params.audience).success ? AudienceSchema.parse(params.audience) : undefined };
  const config = generationConfig();
  return <ConversationWorkspace available={config.available} reason={config.reason} initial={initial} />;
}
