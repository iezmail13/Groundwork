"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getOrgContext } from "@/lib/org";
import { id } from "@/lib/validation";

// Comments on work (D106). RLS and the triggers decide who may write, edit
// or delete; these validate input. Discussion boards are retired (D125), so
// nothing here writes to their tables any more.

const slug = z.string().regex(/^[a-z0-9-]{1,48}$/);
const kind = z.enum(["task"]);
const body = z
  .string()
  .transform((s) => s.trim())
  .pipe(z.string().min(1, "Write something first.").max(4000, "Keep it under 4000 characters."));

export type CommentResult = { ok: true } | { ok: false; error: string };

function revalidate() {
  revalidatePath("/[orgSlug]/tasks/[taskId]", "page");
}

export async function addComment(input: { orgSlug: string; kind: "task"; targetId: string; body: string }): Promise<CommentResult> {
  const parsed = z.object({ orgSlug: slug, kind, targetId: id, body }).safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Couldn't post." };
  const ctx = await getOrgContext(parsed.data.orgSlug);
  const supabase = await createClient();
  const { targetId, body: text } = parsed.data;
  const { error } = await supabase.from("task_comments").insert({ organization_id: ctx.org.id, task_id: targetId, author_id: ctx.userId, body: text });
  revalidate();
  return error ? { ok: false, error: "Couldn't post. You may no longer be able to see this." } : { ok: true };
}

export async function editComment(input: { kind: "task"; commentId: string; body: string }): Promise<CommentResult> {
  const parsed = z.object({ kind, commentId: id, body }).safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Couldn't save." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("task_comments")
    .update({ body: parsed.data.body })
    .eq("id", parsed.data.commentId)
    .select("id");
  revalidate();
  return error || !data?.length ? { ok: false, error: "Couldn't save that edit." } : { ok: true };
}

export async function deleteComment(input: { kind: "task"; commentId: string }): Promise<CommentResult> {
  const parsed = z.object({ kind, commentId: id }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Couldn't delete." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("task_comments")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", parsed.data.commentId)
    .select("id");
  revalidate();
  return error || !data?.length ? { ok: false, error: "Couldn't delete that." } : { ok: true };
}
