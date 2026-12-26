import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";

export type WhiteboardObject = Database["public"]["Tables"]["whiteboard_objects"]["Row"];

export type WhiteboardSummary = {
  id: string;
  title: string;
  projectId: string | null;
  projectName: string | null;
  joinCode: string;
  pinned: boolean;
  eventId: string | null;
  createdBy: string | null;
  lastEdited: string;
  objects: number;
};

/** The boards the viewer can see (RLS decides), most recently edited first. */
export async function getWhiteboards(orgId: string): Promise<WhiteboardSummary[]> {
  const supabase = await createClient();
  const [{ data: boards, error }, { data: objects }] = await Promise.all([
    supabase
      .from("whiteboards")
      .select("id, title, project_id, join_code, pinned, event_id, created_by, updated_at, project:projects(name)")
      .eq("organization_id", orgId),
    supabase.from("whiteboard_objects").select("whiteboard_id, updated_at").eq("organization_id", orgId),
  ]);
  if (error) throw error;
  const latest = new Map<string, { at: string; n: number }>();
  for (const o of objects ?? []) {
    const cur = latest.get(o.whiteboard_id) ?? { at: "", n: 0 };
    latest.set(o.whiteboard_id, { at: o.updated_at > cur.at ? o.updated_at : cur.at, n: cur.n + 1 });
  }
  return (boards ?? [])
    .map((b) => {
      const l = latest.get(b.id);
      return {
        id: b.id,
        title: b.title,
        projectId: b.project_id,
        projectName: b.project?.name ?? null,
        joinCode: b.join_code,
        pinned: b.pinned,
        eventId: b.event_id,
        createdBy: b.created_by,
        lastEdited: l && l.at > b.updated_at ? l.at : b.updated_at,
        objects: l?.n ?? 0,
      };
    })
    .sort((a, b) => b.lastEdited.localeCompare(a.lastEdited));
}

export async function getWhiteboard(boardId: string) {
  const supabase = await createClient();
  const [{ data: board }, { data: objects }] = await Promise.all([
    supabase
      .from("whiteboards")
      .select("id, organization_id, title, project_id, join_code, pinned, event_id, created_by, project:projects(name, status)")
      .eq("id", boardId)
      .maybeSingle(),
    supabase.from("whiteboard_objects").select("*").eq("whiteboard_id", boardId).order("z").order("created_at"),
  ]);
  if (!board) return null;
  const { data: canEdit } = await supabase.rpc("can_edit_whiteboard", { board: boardId });
  return { board, objects: objects ?? [], canEdit: Boolean(canEdit) };
}
