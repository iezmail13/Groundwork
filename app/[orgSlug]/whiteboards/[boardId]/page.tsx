import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ArrowLeft, Pin, PinOff } from "@/components/ui/icons";
import { PageHeader } from "@/components/ui/page-header";
import { SubmitButton } from "@/components/ui/submit-button";
import { WhiteboardCanvas } from "@/components/whiteboards/whiteboard-canvas";
import { DeleteWhiteboardButton, RenameWhiteboardButton, ScheduleWhiteboardButton } from "@/components/whiteboards/board-dialogs";
import { setWhiteboardPinned } from "@/app/[orgSlug]/whiteboards/actions";
import { getOrgContext } from "@/lib/org";
import { createClient } from "@/lib/supabase/server";
import { getWhiteboard } from "@/lib/whiteboards";
import { lower } from "@/lib/terminology/t";
import { id as uuid } from "@/lib/validation";

export async function generateMetadata({ params }: PageProps<"/[orgSlug]/whiteboards/[boardId]">): Promise<Metadata> {
  const { boardId } = await params;
  if (!uuid.safeParse(boardId).success) return {};
  const data = await getWhiteboard(boardId);
  return { title: data?.board.title };
}

export default async function WhiteboardPage({ params }: PageProps<"/[orgSlug]/whiteboards/[boardId]">) {
  const { orgSlug, boardId } = await params;
  if (!uuid.safeParse(boardId).success) notFound();
  const ctx = await getOrgContext(orgSlug);
  const { t, base, org, today } = ctx;
  const data = await getWhiteboard(boardId);
  if (!data || data.board.organization_id !== org.id) notFound();
  const { board, objects, canEdit } = data;
  const supabase = await createClient();
  const { data: profile } = await supabase.from("profiles").select("full_name, email").eq("id", ctx.userId).maybeSingle();
  const name = profile?.full_name || profile?.email || ctx.userEmail;
  const canDelete = board.created_by === ctx.userId || ctx.canManage;
  const plural = t("whiteboard", "other");

  return (
    <div className="flex flex-col gap-5">
      <Link href={`${base}/whiteboards`} className="inline-flex items-center gap-1.5 self-start font-heading font-semibold text-accent hover:underline">
        <ArrowLeft aria-hidden className="size-4" />
        All {lower(plural)}
      </Link>
      <PageHeader
        summary={
          <>
            {board.project?.name ?? "Everyone"} · Join code{" "}
            <span className="font-bold tracking-[0.15em] text-ink tabular-nums">{board.join_code}</span>
            {board.pinned ? " · Pinned to the dashboard" : null}
          </>
        }
        title={board.title}
        actions={
          canEdit ? (
            <>
              <form action={setWhiteboardPinned}>
                <input type="hidden" name="orgSlug" value={orgSlug} />
                <input type="hidden" name="id" value={board.id} />
                <input type="hidden" name="pinned" value={board.pinned ? "false" : "true"} />
                <SubmitButton variant="secondary" size="sm">
                  {board.pinned ? <PinOff aria-hidden className="size-4" /> : <Pin aria-hidden className="size-4" />}
                  {board.pinned ? "Unpin" : "Pin to dashboard"}
                </SubmitButton>
              </form>
              <ScheduleWhiteboardButton orgSlug={orgSlug} id={board.id} today={today} />
              <RenameWhiteboardButton orgSlug={orgSlug} id={board.id} title={board.title} />
              {canDelete ? <DeleteWhiteboardButton orgSlug={orgSlug} id={board.id} title={board.title} /> : null}
            </>
          ) : null
        }
      />
      <WhiteboardCanvas boardId={board.id} orgId={org.id} me={{ userId: ctx.userId, name }} initialObjects={objects} canEdit={canEdit} />
    </div>
  );
}
