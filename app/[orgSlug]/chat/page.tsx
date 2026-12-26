import { Suspense } from "react";
import type { Metadata } from "next";
import { ChatWorkspace } from "@/components/chat/workspace";
import { getOrgContext } from "@/lib/org";
import { getChannels, getChatPeople } from "@/lib/chat";

export const metadata: Metadata = { title: "Chat" };

export default async function ChatPage({ params }: PageProps<"/[orgSlug]/chat">) {
  const { orgSlug } = await params;
  const ctx = await getOrgContext(orgSlug);
  const people = await getChatPeople(ctx);
  const channels = await getChannels(ctx, people);
  return (
    <Suspense>
      <ChatWorkspace orgSlug={ctx.org.slug} initial={{ me: ctx.userId, channels, people }} canPost={ctx.canWrite} />
    </Suspense>
  );
}
