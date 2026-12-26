"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getOrgContext } from "@/lib/org";
import { dbFailure, failure, formObject, invalid, success, type ActionState } from "@/lib/action-state";
import { id, isoDate, slugInput, time } from "@/lib/validation";
import { zonedTimeToUtc } from "@/lib/dates";

const title = z.string().trim().min(1, "Give it a name.").max(120, "Keep the name under 120 characters.");

const createInput = z.object({
  orgSlug: slugInput,
  title,
  projectId: z.union([id, z.literal("")]).optional(),
});

export async function createWhiteboard(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = createInput.safeParse(formObject(formData));
  if (!parsed.success) return invalid(parsed.error);
  const ctx = await getOrgContext(parsed.data.orgSlug);
  const supabase = await createClient();
  const boardId = crypto.randomUUID();
  const { error } = await supabase.from("whiteboards").insert({
    id: boardId,
    organization_id: ctx.org.id,
    project_id: parsed.data.projectId || null,
    title: parsed.data.title,
    created_by: ctx.userId,
  });
  if (error) return dbFailure(error);
  revalidatePath("/[orgSlug]", "layout");
  redirect(`${ctx.base}/whiteboards/${boardId}`);
}

const joinInput = z.object({
  orgSlug: slugInput,
  code: z
    .string()
    .trim()
    .transform((s) => s.replace(/\D/g, ""))
    .pipe(z.string().regex(/^\d{6}$/, "Codes are six digits.")),
});

export async function joinWhiteboard(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = joinInput.safeParse(formObject(formData));
  if (!parsed.success) return invalid(parsed.error);
  const ctx = await getOrgContext(parsed.data.orgSlug);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("join_whiteboard", { code: parsed.data.code });
  if (error || !data) return failure("No whiteboard you can open has that code.");
  redirect(`${ctx.base}/whiteboards/${data}`);
}

const updateInput = z.object({ orgSlug: slugInput, id, title });

export async function renameWhiteboard(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = updateInput.safeParse(formObject(formData));
  if (!parsed.success) return invalid(parsed.error);
  const supabase = await createClient();
  const { data, error } = await supabase.from("whiteboards").update({ title: parsed.data.title }).eq("id", parsed.data.id).select("id");
  if (error) return dbFailure(error);
  if (!data?.length) return failure("You can't change this, or it no longer exists.");
  revalidatePath("/[orgSlug]", "layout");
  return success("Saved.");
}

const pinInput = z.object({ orgSlug: slugInput, id, pinned: z.enum(["true", "false"]) });

/** Pins a board to everyone's dashboard, or takes it off. */
export async function setWhiteboardPinned(formData: FormData): Promise<void> {
  const parsed = pinInput.safeParse(formObject(formData));
  if (!parsed.success) throw new Error("Invalid request.");
  const supabase = await createClient();
  const { error } = await supabase.from("whiteboards").update({ pinned: parsed.data.pinned === "true" }).eq("id", parsed.data.id);
  if (error) throw new Error("Couldn't change the pin. Try again.");
  revalidatePath("/[orgSlug]", "layout");
}

const scheduleInput = z
  .object({ orgSlug: slugInput, id, date: isoDate, start: time, end: time })
  .refine((v) => v.end > v.start, { message: "End after it starts.", path: ["end"] });

/** Puts a session on the board in the calendar, as an ordinary event that links back to it. */
export async function scheduleWhiteboard(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = scheduleInput.safeParse(formObject(formData));
  if (!parsed.success) return invalid(parsed.error);
  const ctx = await getOrgContext(parsed.data.orgSlug);
  const supabase = await createClient();
  const { data: board } = await supabase.from("whiteboards").select("id, title, project_id").eq("id", parsed.data.id).maybeSingle();
  if (!board) return failure("This whiteboard no longer exists.");
  const eventId = crypto.randomUUID();
  const { error } = await supabase.from("events").insert({
    id: eventId,
    organization_id: ctx.org.id,
    project_id: board.project_id,
    title: board.title,
    description: `${ctx.t("whiteboard")}: ${ctx.base}/whiteboards/${board.id}`,
    starts_at: zonedTimeToUtc(parsed.data.date, parsed.data.start, ctx.tz).toISOString(),
    ends_at: zonedTimeToUtc(parsed.data.date, parsed.data.end, ctx.tz).toISOString(),
    all_day: false,
    created_by: ctx.userId,
  });
  if (error) return dbFailure(error);
  await supabase.from("whiteboards").update({ event_id: eventId }).eq("id", board.id);
  revalidatePath("/[orgSlug]", "layout");
  return success("Added to the calendar.");
}

export async function deleteWhiteboard(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = z.object({ orgSlug: slugInput, id }).safeParse(formObject(formData));
  if (!parsed.success) return failure("Invalid request.");
  const ctx = await getOrgContext(parsed.data.orgSlug);
  const supabase = await createClient();
  const { data, error } = await supabase.from("whiteboards").delete().eq("id", parsed.data.id).select("id");
  if (error) return dbFailure(error);
  if (!data?.length) return failure("Only the person who made this, or someone who manages the organization, can delete it.");
  revalidatePath("/[orgSlug]", "layout");
  redirect(`${ctx.base}/whiteboards`);
}
