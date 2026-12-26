"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getOrgContext } from "@/lib/org";

// Search from the top bar (D119). Every query runs as the viewer, so RLS
// decides what comes back: programs they're on, tasks can_view_task() lets
// them see, documents in those programs, and members of their organization.

export type SearchHit = { kind: "project" | "task" | "document" | "person"; id: string; title: string; detail: string | null; href: string };

const input = z.object({
  orgSlug: z.string().regex(/^[a-z0-9-]{1,48}$/),
  q: z
    .string()
    .transform((s) => s.trim().slice(0, 80))
    .pipe(z.string().min(2)),
});

/** Escapes the wildcards of an ILIKE pattern. */
function pattern(q: string): string {
  return `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

export async function searchEverything(raw: { orgSlug: string; q: string }): Promise<SearchHit[]> {
  const parsed = input.safeParse(raw);
  if (!parsed.success) return [];
  const { orgSlug, q } = parsed.data;
  const ctx = await getOrgContext(orgSlug);
  const supabase = await createClient();
  const like = pattern(q);
  const org = ctx.org.id;

  const [projects, tasks, documents, people] = await Promise.all([
    supabase.from("projects").select("id, name, status").eq("organization_id", org).ilike("name", like).order("name").limit(5),
    supabase
      .from("tasks")
      .select("id, title, project:projects(name)")
      .eq("organization_id", org)
      .ilike("title", like)
      .order("updated_at", { ascending: false })
      .limit(6),
    supabase.from("documents").select("id, name, mime_type").eq("organization_id", org).ilike("name", like).order("name").limit(5),
    supabase
      .from("memberships")
      .select("user_id, role, profile:profiles!inner(full_name, email)")
      .eq("organization_id", org)
      .or(`full_name.ilike.${like.replace(/[,()]/g, "")},email.ilike.${like.replace(/[,()]/g, "")}`, { referencedTable: "profiles" })
      .limit(5),
  ]);

  const hits: SearchHit[] = [];
  for (const p of projects.data ?? []) {
    hits.push({ kind: "project", id: p.id, title: p.name, detail: null, href: `${ctx.base}/projects/${p.id}` });
  }
  for (const task of tasks.data ?? []) {
    hits.push({ kind: "task", id: task.id, title: task.title, detail: task.project?.name ?? null, href: `${ctx.base}/tasks/${task.id}` });
  }
  for (const d of documents.data ?? []) {
    hits.push({ kind: "document", id: d.id, title: d.name, detail: null, href: `${ctx.base}/documents?q=${encodeURIComponent(d.name.slice(0, 100))}` });
  }
  for (const m of people.data ?? []) {
    const name = m.profile?.full_name || m.profile?.email;
    if (name) hits.push({ kind: "person", id: m.user_id, title: name, detail: ctx.t(`role.${m.role}`), href: `${ctx.base}/members/${m.user_id}` });
  }
  return hits;
}
