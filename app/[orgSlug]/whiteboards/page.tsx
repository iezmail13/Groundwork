import Link from "next/link";
import type { Metadata } from "next";
import { ChalkboardSimpleIcon, Pin } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { JoinWhiteboardForm, NewWhiteboardButton } from "@/components/whiteboards/board-dialogs";
import { getOrgContext } from "@/lib/org";
import { createClient } from "@/lib/supabase/server";
import { getWhiteboards } from "@/lib/whiteboards";
import { formatTimestamp } from "@/lib/dates";
import { lower } from "@/lib/terminology/t";

export async function generateMetadata({ params }: PageProps<"/[orgSlug]/whiteboards">): Promise<Metadata> {
  const { t } = await getOrgContext((await params).orgSlug);
  return { title: t("whiteboard", "other") };
}

export default async function WhiteboardsPage({ params, searchParams }: PageProps<"/[orgSlug]/whiteboards">) {
  const { orgSlug } = await params;
  const sp = await searchParams;
  const ctx = await getOrgContext(orgSlug);
  const { t, org, base, tz } = ctx;
  const supabase = await createClient();
  const [boards, { data: projects }] = await Promise.all([
    getWhiteboards(org.id),
    supabase.from("projects").select("id, name").eq("organization_id", org.id).eq("status", "active").order("name"),
  ]);
  const plural = t("whiteboard", "other");
  const one = lower(t("whiteboard"));
  const newButton = ctx.canWrite ? (
    <NewWhiteboardButton orgSlug={orgSlug} projects={projects ?? []} defaultOpen={sp.new === "1"} />
  ) : null;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        summary={`${boards.length} ${boards.length === 1 ? one : lower(plural)} · ${boards.filter((b) => b.pinned).length} pinned`}
        title={plural}
        actions={newButton}
      />
      <JoinWhiteboardForm orgSlug={orgSlug} />

      {boards.length === 0 ? (
        <EmptyState icon={<ChalkboardSimpleIcon />} title={`No ${lower(plural)} yet`}>
          A {one} is a shared space for sticky notes, shapes and drawing, with everyone&apos;s cursor shown live.
          {ctx.canWrite ? ` Use New ${one} to start one.` : null}
        </EmptyState>
      ) : (
        <div className="ruled-panel overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-left">
            <caption className="sr-only">{plural}</caption>
            <thead>
              <tr className="border-b border-rule font-heading text-[0.95rem] text-ink-muted">
                <th scope="col" className="py-4 pr-4 font-semibold">Name</th>
                <th scope="col" className="py-4 pr-4 font-semibold">Who can see it</th>
                <th scope="col" className="py-4 pr-4 font-semibold">Join code</th>
                <th scope="col" className="py-4 pr-4 font-semibold">Last edited</th>
                <th scope="col" className="py-4 text-right font-semibold">Items</th>
              </tr>
            </thead>
            <tbody>
              {boards.map((b) => (
                <tr key={b.id} className="border-b border-rule hover:bg-alt">
                  <th scope="row" className="py-4 pr-4 font-normal">
                    <Link href={`${base}/whiteboards/${b.id}`} className="inline-flex items-center gap-2 font-heading text-[1.1rem] font-bold hover:underline">
                      {b.title}
                      {b.pinned ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-rule px-2 text-xs font-semibold text-ink-muted">
                          <Pin aria-hidden className="size-3" />
                          Pinned
                        </span>
                      ) : null}
                    </Link>
                  </th>
                  <td className="py-4 pr-4">{b.projectName ?? <span className="text-ink-muted">Everyone</span>}</td>
                  <td className="py-4 pr-4 font-heading font-semibold tracking-[0.15em] tabular-nums">{b.joinCode}</td>
                  <td className="py-4 pr-4 text-ink-muted">{formatTimestamp(b.lastEdited, tz)}</td>
                  <td className="py-4 text-right tabular-nums">{b.objects}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
