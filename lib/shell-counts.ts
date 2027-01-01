import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { OrgContext } from "@/lib/org";

/**
 * The counts beside sidebar items (D119), read as the viewer so RLS decides
 * what counts: open work given to them, and the whiteboards they can see.
 */
export async function getShellCounts(ctx: OrgContext): Promise<{ tasks: number; whiteboards: number }> {
  const supabase = await createClient();
  const [{ count: tasks }, { count: whiteboards }] = await Promise.all([
    supabase
      .from("tasks")
      .select("id, task_assignees!inner(membership_id)", { count: "exact", head: true })
      .eq("organization_id", ctx.org.id)
      .neq("status", "done")
      .eq("task_assignees.membership_id", ctx.membershipId),
    supabase.from("whiteboards").select("id", { count: "exact", head: true }).eq("organization_id", ctx.org.id),
  ]);
  return { tasks: tasks ?? 0, whiteboards: whiteboards ?? 0 };
}
