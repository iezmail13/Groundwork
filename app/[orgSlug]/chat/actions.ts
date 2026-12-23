"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getOrgContext } from "@/lib/org";
import { getChannels, getChatPeople, getChatUnread, getConversation, type ChatChannel, type ChatMessage, type ChatPerson } from "@/lib/chat";
import { MAX_MESSAGE_LENGTH } from "@/lib/chat-text";
import { id, MAX_UPLOAD_BYTES, sanitizeFileName, uploadRequestInput } from "@/lib/validation";
import { DEMO_ONLY } from "@/lib/demo";
import { inDemo } from "@/lib/demo-server";

// Chat (D106). Every read and write goes through RLS and can_view_channel();
// these actions validate input and shape results for the panel.

const slug = z.string().regex(/^[a-z0-9-]{1,48}$/);
const body = z
  .string()
  .transform((s) => s.trim())
  .pipe(z.string().min(1, "Write a message first.").max(MAX_MESSAGE_LENGTH, `Keep it under ${MAX_MESSAGE_LENGTH} characters.`));

export type ChatOverview =
  | { ok: true; me: string; channels: ChatChannel[]; people: Record<string, ChatPerson>; unread: number }
  | { ok: false };

export async function loadChat(input: { orgSlug: string }): Promise<ChatOverview> {
  const parsed = z.object({ orgSlug: slug }).safeParse(input);
  if (!parsed.success) return { ok: false };
  const ctx = await getOrgContext(parsed.data.orgSlug);
  const people = await getChatPeople(ctx);
  const channels = await getChannels(ctx, people);
  const unread = channels.filter((c) => c.joined && !c.muted).reduce((s, c) => s + c.unread, 0);
  return { ok: true, me: ctx.userId, channels, people, unread };
}

export async function chatUnread(input: { orgSlug: string }): Promise<number | null> {
  const parsed = z.object({ orgSlug: slug }).safeParse(input);
  if (!parsed.success) return null;
  return getChatUnread(await getOrgContext(parsed.data.orgSlug));
}

export type ConversationData =
  | {
      ok: true;
      messages: ChatMessage[];
      mentionable: string[];
      more: boolean;
      /** When the viewer last read it before this visit, for the "new messages" divider. */
      lastReadAt: string | null;
      /** Whether the viewer may post (viewers read only, D119). */
      canPost: boolean;
      /** Whether the viewer may rename the team, change who's on it or delete it. */
      canManage: boolean;
    }
  | { ok: false; error: string };

/** A conversation's latest messages; opening it marks it read. */
export async function loadConversation(input: { orgSlug: string; channelId: string }): Promise<ConversationData> {
  const parsed = z.object({ orgSlug: slug, channelId: id }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "That conversation doesn't exist." };
  const ctx = await getOrgContext(parsed.data.orgSlug);
  const supabase = await createClient();
  const [{ data: read }, { data: canManage }] = await Promise.all([
    supabase.from("chat_reads").select("last_read_at").eq("channel_id", parsed.data.channelId).eq("user_id", ctx.userId).maybeSingle(),
    supabase.rpc("can_manage_team", { channel: parsed.data.channelId }),
  ]);
  const { error } = await supabase.rpc("mark_channel_read", { channel: parsed.data.channelId });
  if (error) return { ok: false, error: "You can't see that conversation." };
  const data = await getConversation(ctx, parsed.data.channelId);
  return { ok: true, ...data, lastReadAt: read?.last_read_at ?? null, canPost: ctx.canWrite, canManage: Boolean(canManage) };
}

export type ChatUploadTicket = { ok: true; path: string; token: string } | { ok: false; error: string };

/**
 * Step 1 of sending a file: a signed upload URL for a server-chosen path in
 * the conversation's folder, {org}/chat/{channel}/{uuid}-{filename}. Storage
 * refuses the upload unless the sender can see the conversation.
 */
export async function requestChatUpload(input: {
  orgSlug: string;
  channelId: string;
  fileName: string;
  size: number;
  mimeType: string;
}): Promise<ChatUploadTicket> {
  const ctx = await getOrgContext(z.object({ orgSlug: slug }).parse({ orgSlug: input.orgSlug }).orgSlug);
  const channel = id.safeParse(input.channelId);
  const file = uploadRequestInput.safeParse({ organizationId: ctx.org.id, fileName: input.fileName, size: input.size, mimeType: input.mimeType });
  if (!channel.success) return { ok: false, error: "That conversation doesn't exist." };
  if (!file.success) return { ok: false, error: file.error.issues[0]?.message ?? "That file can't be sent." };
  if (!ctx.canWrite) return { ok: false, error: "Viewers can read chat but not post in it." };
  const supabase = await createClient();
  if (await inDemo(supabase)) return { ok: false, error: DEMO_ONLY };
  const path = `${ctx.org.id}/chat/${channel.data}/${crypto.randomUUID()}-${sanitizeFileName(file.data.fileName)}`;
  const { data, error } = await supabase.storage.from("documents").createSignedUploadUrl(path);
  if (error || !data) return { ok: false, error: "Couldn't start the upload. Try again." };
  return { ok: true, path: data.path, token: data.token };
}

export type SendResult = { ok: true } | { ok: false; error: string };

const sentFile = z.object({
  path: z.string().min(1).max(1024),
  name: z.string().min(1).max(255),
});

export async function sendMessage(input: {
  orgSlug: string;
  channelId: string;
  body: string;
  files?: { path: string; name: string }[];
}): Promise<SendResult> {
  const parsed = z
    .object({
      orgSlug: slug,
      channelId: id,
      body: z.string().max(MAX_MESSAGE_LENGTH, `Keep it under ${MAX_MESSAGE_LENGTH} characters.`),
      files: z.array(sentFile).max(10, "Send at most 10 files at once.").default([]),
    })
    .safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Couldn't send." };
  const { channelId, files } = parsed.data;
  // a message that is only files says what it carries
  const text = parsed.data.body.trim() || files.map((f) => f.name).join(", ");
  const checked = body.safeParse(text);
  if (!checked.success) return { ok: false, error: checked.error.issues[0]?.message ?? "Write a message first." };
  const ctx = await getOrgContext(parsed.data.orgSlug);
  const folder = `${ctx.org.id}/chat/${channelId}/`;
  if (files.some((f) => !f.path.startsWith(folder) || f.path.includes(".."))) return { ok: false, error: "Those files don't belong to this conversation." };
  const supabase = await createClient();

  // the size and type storage recorded, not what the browser said
  const stored = new Map<string, { size: number; mimeType: string }>();
  for (const f of files) {
    const { data: info } = await supabase.storage.from("documents").info(f.path);
    const size = Number(info?.size ?? 0);
    if (!info || size < 1 || size > MAX_UPLOAD_BYTES) return { ok: false, error: `${f.name} didn't finish uploading. Try again.` };
    stored.set(f.path, { size, mimeType: info.contentType ?? "application/octet-stream" });
  }

  const messageId = crypto.randomUUID();
  const { error } = await supabase
    .from("chat_messages")
    .insert({ id: messageId, organization_id: ctx.org.id, channel_id: channelId, sender_id: ctx.userId, body: checked.data });
  if (error) return { ok: false, error: "Couldn't send. You may no longer be in this conversation." };
  if (files.length) {
    const { error: fileError } = await supabase.from("chat_attachments").insert(
      files.map((f) => ({
        organization_id: ctx.org.id,
        channel_id: channelId,
        message_id: messageId,
        storage_path: f.path,
        file_name: f.name,
        mime_type: stored.get(f.path)!.mimeType,
        size_bytes: stored.get(f.path)!.size,
        uploaded_by: ctx.userId,
      })),
    );
    if (fileError) return { ok: false, error: "Your message went, but its files didn't. Try attaching them again." };
  }
  return { ok: true };
}

export async function editMessage(input: { messageId: string; body: string }): Promise<SendResult> {
  const parsed = z.object({ messageId: id, body }).safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Couldn't save." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("chat_messages").update({ body: parsed.data.body }).eq("id", parsed.data.messageId).select("id");
  return error || !data?.length ? { ok: false, error: "Couldn't save that edit." } : { ok: true };
}

export async function deleteMessage(input: { messageId: string }): Promise<SendResult> {
  const parsed = z.object({ messageId: id }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Couldn't delete." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("chat_messages")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", parsed.data.messageId)
    .select("id");
  return error || !data?.length ? { ok: false, error: "Couldn't delete that message." } : { ok: true };
}

export async function openDirect(input: { orgSlug: string; userId: string }): Promise<{ ok: true; channelId: string } | { ok: false; error: string }> {
  const parsed = z.object({ orgSlug: slug, userId: id }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Pick someone to message." };
  const ctx = await getOrgContext(parsed.data.orgSlug);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("open_direct_channel", { org: ctx.org.id, other: parsed.data.userId });
  return error || !data ? { ok: false, error: "Couldn't start that conversation." } : { ok: true, channelId: data };
}

/** Muting a conversation (from its header) stops its notifications, not its unread count. */
export async function setChannelMuted(input: { orgSlug: string; channelId: string; muted: boolean }): Promise<SendResult> {
  const parsed = z.object({ orgSlug: slug, channelId: id, muted: z.boolean() }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Couldn't change that." };
  const ctx = await getOrgContext(parsed.data.orgSlug);
  const supabase = await createClient();
  const { error } = parsed.data.muted
    ? await supabase
        .from("notification_mutes")
        .insert({ organization_id: ctx.org.id, user_id: ctx.userId, muted_channel_id: parsed.data.channelId })
    : await supabase.from("notification_mutes").delete().eq("user_id", ctx.userId).eq("muted_channel_id", parsed.data.channelId);
  return error ? { ok: false, error: "Couldn't change that." } : { ok: true };
}

// Teams (D119, D122) -----------------------------------------------------------------------------

const teamName = z
  .string()
  .transform((v) => v.trim())
  .pipe(z.string().min(1, "Give the team a name.").max(60, "Keep the name under 60 characters."));

export async function createTeam(input: { orgSlug: string; name: string; members: string[] }): Promise<{ ok: true; channelId: string } | { ok: false; error: string }> {
  const parsed = z.object({ orgSlug: slug, name: teamName, members: z.array(id).max(200) }).safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Couldn't start that team." };
  const ctx = await getOrgContext(parsed.data.orgSlug);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_chat_team", { org: ctx.org.id, team_name: parsed.data.name, members: parsed.data.members });
  return error || !data ? { ok: false, error: "Couldn't start that team." } : { ok: true, channelId: data };
}

export async function renameTeam(input: { channelId: string; name: string }): Promise<SendResult> {
  const parsed = z.object({ channelId: id, name: teamName }).safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Couldn't rename it." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("rename_chat_team", { channel: parsed.data.channelId, team_name: parsed.data.name });
  return error ? { ok: false, error: "Only whoever started the team, or someone who runs the organization, can rename it." } : { ok: true };
}

export async function deleteTeam(input: { channelId: string }): Promise<SendResult> {
  const parsed = z.object({ channelId: id }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Couldn't delete it." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_chat_team", { channel: parsed.data.channelId });
  return error ? { ok: false, error: "Only whoever started the team, or someone who runs the organization, can delete it." } : { ok: true };
}

export async function addTeamMembers(input: { orgSlug: string; channelId: string; userIds: string[] }): Promise<SendResult> {
  const parsed = z.object({ orgSlug: slug, channelId: id, userIds: z.array(id).min(1, "Pick someone to add.").max(200) }).safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Couldn't add them." };
  const ctx = await getOrgContext(parsed.data.orgSlug);
  const supabase = await createClient();
  const { error } = await supabase
    .from("chat_team_members")
    .upsert(
      parsed.data.userIds.map((u) => ({ organization_id: ctx.org.id, channel_id: parsed.data.channelId, user_id: u })),
      { onConflict: "channel_id,user_id", ignoreDuplicates: true },
    );
  return error ? { ok: false, error: "Couldn't add them to the team." } : { ok: true };
}

/** Takes someone off a team; taking yourself off is leaving it. */
export async function removeTeamMember(input: { channelId: string; userId: string }): Promise<SendResult> {
  const parsed = z.object({ channelId: id, userId: id }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Couldn't change the team." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("chat_team_members")
    .delete()
    .eq("channel_id", parsed.data.channelId)
    .eq("user_id", parsed.data.userId)
    .select("user_id");
  return error || !data?.length ? { ok: false, error: "Couldn't change the team." } : { ok: true };
}
