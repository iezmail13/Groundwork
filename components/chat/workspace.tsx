"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Bell,
  BellOff,
  Download,
  File as FileIcon,
  HashIcon,
  LogOut,
  Pencil,
  Plus,
  Trash2,
  UsersFourIcon,
  Users,
  X,
} from "@/components/ui/icons";
import { Avatar } from "@/components/people/avatar";
import { PresenceBadge } from "@/components/people/presence";
import { DialogButton } from "@/components/ui/modal";
import { Field, Input } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { useT } from "@/lib/terminology/context";
import { lower } from "@/lib/terminology/t";
import { fromTokens } from "@/lib/chat-text";
import { mimeTypeFor } from "@/lib/validation";
import type { ChatAttachment, ChatChannel, ChatMessage, ChatPerson } from "@/lib/chat";
import { Composer, MessageBody, UnreadBadge, useBroadcast, useChat } from "@/components/chat/chat";
import {
  addTeamMembers,
  createTeam,
  deleteMessage,
  deleteTeam,
  editMessage,
  loadChat,
  loadConversation,
  openDirect,
  removeTeamMember,
  renameTeam,
  requestChatUpload,
  sendMessage,
  setChannelMuted,
  type ConversationData,
} from "@/app/[orgSlug]/chat/actions";

// The full-screen Chat workspace (D119, D122): conversations on the left, the
// open conversation in the middle, its people on the right. Everything read
// here comes through RLS and can_view_channel(); viewers read but can't post.

type Overview = { me: string; channels: ChatChannel[]; people: Record<string, ChatPerson> };
type Loaded = Extract<ConversationData, { ok: true }>;

const TYPING_CLEARS_MS = 4000;

export function ChatWorkspace({ orgSlug, initial, canPost }: { orgSlug: string; initial: Overview; canPost: boolean }) {
  const chat = useChat();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [overview, setOverview] = useState<Overview>(initial);
  const [showPeople, setShowPeople] = useState(false);
  const selectedId = params.get("c");
  const channel = overview.channels.find((c) => c.id === selectedId) ?? null;
  // on a wide screen, a conversation is always open: Everyone until one is picked
  const fallback = overview.channels[0] ?? null;

  const reload = useCallback(async () => {
    const data = await loadChat({ orgSlug });
    if (data.ok) setOverview({ me: data.me, channels: data.channels, people: data.people });
  }, [orgSlug]);

  // news in any of the viewer's conversations refreshes the list
  useBroadcast([`user:${initial.me}:chat`], () => void reload());

  const pick = useCallback((id: string | null) => router.replace(id ? `${pathname}?c=${id}` : pathname, { scroll: false }), [router, pathname]);

  const open = channel ?? (selectedId ? null : fallback);

  return (
    <div className="-mx-4 -mt-6 -mb-16 flex h-[calc(100dvh-4.5rem)] min-h-[32rem] border-t border-rule sm:-mx-8 sm:-mt-8">
      <h1 className="sr-only">Chat</h1>
      <ConversationList
        orgSlug={orgSlug}
        overview={overview}
        activeId={open?.id ?? null}
        canPost={canPost}
        onPick={pick}
        onChanged={reload}
        // on a narrow screen the list and the conversation take turns
        className={selectedId ? "hidden md:flex" : "flex"}
      />
      <section aria-label="Conversation" className={`min-w-0 flex-1 flex-col ${selectedId ? "flex" : "hidden md:flex"}`}>
        {open ? (
          <Conversation
            key={open.id}
            orgSlug={orgSlug}
            channel={open}
            me={overview.me}
            people={overview.people}
            canPost={canPost}
            showPeople={showPeople}
            onTogglePeople={() => setShowPeople((v) => !v)}
            onBack={() => pick(null)}
            onChanged={() => {
              void reload();
              chat.refreshUnread();
            }}
            onGone={() => {
              pick(null);
              void reload();
            }}
            version={chat.version}
          />
        ) : (
          <p className="p-6 text-ink-muted">You can&apos;t see that conversation any more. Pick another from the list.</p>
        )}
      </section>
    </div>
  );
}

// The conversation list ----------------------------------------------------------------------------

function ConversationList({
  orgSlug,
  overview,
  activeId,
  canPost,
  onPick,
  onChanged,
  className,
}: {
  orgSlug: string;
  overview: Overview;
  activeId: string | null;
  canPost: boolean;
  onPick: (id: string) => void;
  onChanged: () => Promise<void>;
  className: string;
}) {
  const t = useT();
  const [picking, setPicking] = useState(false);
  const [query, setQuery] = useState("");
  const [pending, start] = useTransition();

  const groups = useMemo(
    () => [
      { key: "org", label: "Everyone", items: overview.channels.filter((c) => c.kind === "org") },
      { key: "team", label: "Teams", items: overview.channels.filter((c) => c.kind === "team") },
      { key: "project", label: t("project", "other"), items: overview.channels.filter((c) => c.kind === "project") },
      { key: "direct", label: "Direct messages", items: overview.channels.filter((c) => c.kind === "direct") },
    ],
    [overview, t],
  );

  const others = useMemo(
    () =>
      Object.values(overview.people)
        .filter((p) => p.userId !== overview.me && p.name.toLowerCase().includes(query.trim().toLowerCase()))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [overview, query],
  );

  const startDirect = (userId: string) =>
    start(async () => {
      const result = await openDirect({ orgSlug, userId });
      if (result.ok) {
        setPicking(false);
        setQuery("");
        await onChanged();
        onPick(result.channelId);
      }
    });

  const empty: Record<string, string> = {
    team: canPost ? "No teams yet. Start one for a group that works together." : "You're not on a team yet.",
    project: `You're not on any ${lower(t("project", "other"))} yet.`,
    direct: "No direct messages yet.",
  };

  return (
    <nav aria-label="Conversations" aria-busy={pending} className={`w-full shrink-0 flex-col border-r border-rule bg-alt md:w-72 ${className}`}>
      <div className="min-h-0 flex-1 overflow-y-auto py-2">
        {groups.map((g) => (
          <section key={g.key} aria-labelledby={`chat-${g.key}`} className="py-2">
            <div className="flex items-center justify-between gap-2 px-4 py-1">
              <h2 id={`chat-${g.key}`} className="font-heading text-xs font-bold tracking-wide text-ink-muted uppercase">
                {g.label}
              </h2>
              {g.key === "team" && canPost ? (
                <NewTeamButton orgSlug={orgSlug} people={overview.people} me={overview.me} onCreated={async (id) => (await onChanged(), onPick(id))} />
              ) : null}
              {g.key === "direct" ? (
                <button
                  type="button"
                  onClick={() => setPicking((v) => !v)}
                  aria-expanded={picking}
                  className="inline-flex min-h-8 items-center gap-1 rounded-md px-1.5 font-heading text-xs font-semibold text-accent hover:underline"
                >
                  <Plus aria-hidden className="size-3.5" />
                  New message
                </button>
              ) : null}
            </div>
            {g.key === "direct" && picking ? (
              <div className="px-4 pb-2">
                <label htmlFor="chat-person-search" className="sr-only">
                  Find someone to message
                </label>
                <input
                  id="chat-person-search"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Find someone…"
                  className="w-full rounded-md border border-rule bg-canvas px-2.5 py-1.5 text-sm focus-visible:outline-2 focus-visible:outline-offset-2"
                />
                <ul className="mt-1 max-h-48 overflow-y-auto">
                  {others.map((p) => (
                    <li key={p.userId}>
                      <button
                        type="button"
                        onClick={() => startDirect(p.userId)}
                        className="flex w-full items-center gap-2 rounded-md px-1.5 py-1.5 text-left text-sm hover:bg-canvas"
                      >
                        <Avatar name={p.name} initials={p.initials} photoUrl={p.photoUrl} size="xs" />
                        <span className="min-w-0 flex-1 truncate">{p.name}</span>
                        <PresenceBadge userId={p.userId} compact />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {g.items.length === 0 && g.key !== "org" ? (
              <p className="px-4 py-1 text-sm text-ink-muted">{empty[g.key]}</p>
            ) : (
              <ul className="px-2">
                {g.items.map((c) => (
                  <li key={c.id}>
                    <ChannelRow channel={c} people={overview.people} active={c.id === activeId} onPick={() => onPick(c.id)} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </nav>
  );
}

function ChannelMark({ channel, people }: { channel: ChatChannel; people: Record<string, ChatPerson> }) {
  if (channel.kind === "direct") {
    const other = channel.otherUserId ? people[channel.otherUserId] : undefined;
    return <Avatar name={channel.title} initials={other?.initials ?? "?"} photoUrl={other?.photoUrl ?? null} size="xs" />;
  }
  const Icon = channel.kind === "team" ? UsersFourIcon : HashIcon;
  return (
    <span aria-hidden className="inline-flex size-6 shrink-0 items-center justify-center rounded-md border border-rule bg-canvas">
      <Icon className="size-3.5" />
    </span>
  );
}

function ChannelRow({ channel, people, active, onPick }: { channel: ChatChannel; people: Record<string, ChatPerson>; active: boolean; onPick: () => void }) {
  return (
    <button
      type="button"
      onClick={onPick}
      aria-current={active ? "page" : undefined}
      data-channel={channel.kind}
      className={`flex min-h-10 w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors ${
        active ? "bg-accent-tint font-bold text-accent" : "hover:bg-canvas"
      } ${channel.unread && !active ? "font-semibold" : ""}`}
    >
      <ChannelMark channel={channel} people={people} />
      <span className="min-w-0 flex-1 truncate text-sm">{channel.title}</span>
      {channel.kind === "direct" ? <PresenceBadge userId={channel.otherUserId} compact /> : null}
      {channel.muted ? (
        <span className="inline-flex items-center text-ink-muted">
          <BellOff aria-hidden className="size-3.5" />
          <span className="sr-only">Muted</span>
        </span>
      ) : null}
      <UnreadBadge n={channel.unread} muted={channel.muted} />
    </button>
  );
}

// Teams ---------------------------------------------------------------------------------------------

function PeoplePicker({
  people,
  exclude,
  chosen,
  onChange,
  legend,
}: {
  people: Record<string, ChatPerson>;
  exclude: Set<string>;
  chosen: Set<string>;
  onChange: (next: Set<string>) => void;
  legend: string;
}) {
  const [query, setQuery] = useState("");
  const list = Object.values(people)
    .filter((p) => !exclude.has(p.userId) && p.name.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name));
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1.5 font-heading text-sm font-semibold">{legend}</legend>
      <Input aria-label="Find people" placeholder="Find people…" value={query} onChange={(e) => setQuery(e.target.value)} />
      <ul className="max-h-56 overflow-y-auto rounded-md border border-rule">
        {list.length === 0 ? <li className="px-3 py-2 text-sm text-ink-muted">Nobody else to add.</li> : null}
        {list.map((p) => (
          <li key={p.userId} className="border-b border-rule last:border-b-0">
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 px-3 py-1.5 hover:bg-alt">
              <input
                type="checkbox"
                checked={chosen.has(p.userId)}
                onChange={(e) => {
                  const next = new Set(chosen);
                  if (e.target.checked) next.add(p.userId);
                  else next.delete(p.userId);
                  onChange(next);
                }}
                className="size-4 accent-(--accent)"
              />
              <Avatar name={p.name} initials={p.initials} photoUrl={p.photoUrl} size="xs" />
              <span className="min-w-0 flex-1 truncate text-sm">{p.name}</span>
              <PresenceBadge userId={p.userId} compact />
            </label>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}

function NewTeamButton({
  orgSlug,
  people,
  me,
  onCreated,
}: {
  orgSlug: string;
  people: Record<string, ChatPerson>;
  me: string;
  onCreated: (id: string) => void;
}) {
  return (
    <DialogButton
      variant="ghost"
      size="sm"
      className="!h-8 !px-1.5 text-xs text-accent"
      label="New team"
      icon={<Plus aria-hidden className="size-3.5" />}
      title="New team"
      description="A private conversation for a group. Only the people on it see it, plus the people who run the organization."
    >
      {(close) => <NewTeamForm orgSlug={orgSlug} people={people} me={me} onDone={(id) => (close(), onCreated(id))} />}
    </DialogButton>
  );
}

function NewTeamForm({ orgSlug, people, me, onDone }: { orgSlug: string; people: Record<string, ChatPerson>; me: string; onDone: (id: string) => void }) {
  const [name, setName] = useState("");
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const result = await createTeam({ orgSlug, name, members: [...chosen] });
          if (result.ok) onDone(result.channelId);
          else setError(result.error);
        });
      }}
    >
      <Field label="Name" htmlFor="team-name" error={error ?? undefined}>
        <Input id="team-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required invalid={Boolean(error)} autoFocus />
      </Field>
      <PeoplePicker people={people} exclude={new Set([me])} chosen={chosen} onChange={setChosen} legend="Who's on it (you are too)" />
      <Button type="submit" disabled={pending} aria-busy={pending} className="self-start">
        Start team
      </Button>
    </form>
  );
}

// One conversation ---------------------------------------------------------------------------------

function dayLabel(day: string, today: string, yesterday: string): string {
  if (day === today) return "Today";
  if (day === yesterday) return "Yesterday";
  const [y, m, d] = day.split("-").map(Number);
  const date = new Date(Date.UTC(y!, m! - 1, d!));
  const sameYear = day.slice(0, 4) === today.slice(0, 4);
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric", ...(sameYear ? {} : { year: "numeric" }) }).format(date);
}

function localDay(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

function sizeLabel(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function Attachments({ files }: { files: ChatAttachment[] }) {
  if (!files.length) return null;
  return (
    <ul aria-label="Files" className="mt-1.5 flex flex-wrap gap-2">
      {files.map((f) =>
        f.url && f.mimeType.startsWith("image/") ? (
          <li key={f.id}>
            <a href={f.url} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-xl border border-rule hover:border-ink-muted">
              {/* eslint-disable-next-line @next/next/no-img-element -- a signed storage link, not a static asset */}
              <img src={f.url} alt={f.name} className="max-h-48 max-w-72 object-contain" />
            </a>
          </li>
        ) : (
          <li key={f.id}>
            <a
              href={f.url ?? undefined}
              target="_blank"
              rel="noopener noreferrer"
              download={f.name}
              aria-disabled={!f.url}
              className="flex max-w-80 items-center gap-2.5 rounded-xl border border-rule px-3 py-2 transition-[transform,border-color] hover:-translate-y-px hover:border-ink-muted"
            >
              <FileIcon aria-hidden className="size-5 shrink-0 text-accent" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{f.name}</span>
                <span className="block text-xs text-ink-muted">{sizeLabel(f.size)}</span>
              </span>
              <Download aria-hidden className="size-4 shrink-0" />
              <span className="sr-only">Download</span>
            </a>
          </li>
        ),
      )}
    </ul>
  );
}

function Conversation({
  orgSlug,
  channel,
  me,
  people,
  canPost,
  showPeople,
  onTogglePeople,
  onBack,
  onChanged,
  onGone,
  version,
  openHref,
}: {
  orgSlug: string;
  channel: ChatChannel;
  me: string;
  people: Record<string, ChatPerson>;
  canPost: boolean;
  showPeople: boolean;
  onTogglePeople: () => void;
  onBack: () => void;
  onChanged: () => void;
  onGone: () => void;
  version: number;
  /** Set when the conversation sits inside another page: a link to it in Chat, and no people panel. */
  openHref?: string;
}) {
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  // where "new messages" starts: fixed at the first load of this visit
  const [firstNew, setFirstNew] = useState<string | null | undefined>(undefined);
  const [typing, setTyping] = useState<Map<string, number>>(new Map());
  const [muted, setMuted] = useState(channel.muted);
  const [editing, setEditing] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const typingChannel = useRef<ReturnType<ReturnType<typeof createClient>["channel"]> | null>(null);

  const load = useCallback(
    () =>
      loadConversation({ orgSlug, channelId: channel.id }).then((result) => {
        if (result.ok) {
          setData(result);
          setError(null);
          setFirstNew((prev) =>
            prev !== undefined
              ? prev
              : (result.messages.find((m) => m.senderId !== me && !m.deleted && (!result.lastReadAt || m.createdAt > result.lastReadAt))?.id ?? null),
          );
        } else setError(result.error);
      }),
    [orgSlug, channel.id, me],
  );

  const changed = useRef(onChanged);
  useEffect(() => {
    changed.current = onChanged;
  });
  useEffect(() => {
    void load().then(() => changed.current());
  }, [load, version]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const marker = el.querySelector<HTMLElement>("[data-new-divider]");
    if (marker && data && firstNew && !atBottom.current) return;
    if (atBottom.current) el.scrollTop = el.scrollHeight;
  }, [data, firstNew]);

  useBroadcast([`chat:${channel.id}:messages`], () => void load());

  useEffect(() => {
    const supabase = createClient();
    const ch = supabase.channel(`chat:${channel.id}:typing`, { config: { private: true } });
    ch.on("broadcast", { event: "typing" }, ({ payload }) => {
      const who = (payload as { userId?: string }).userId;
      if (!who || who === me) return;
      setTyping((prev) => new Map(prev).set(who, Date.now()));
    });
    void (async () => {
      await supabase.realtime.setAuth();
      ch.subscribe();
    })();
    typingChannel.current = ch;
    const sweep = window.setInterval(() => {
      setTyping((prev) => {
        const now = Date.now();
        const next = new Map([...prev].filter(([, at]) => now - at < TYPING_CLEARS_MS));
        return next.size === prev.size ? prev : next;
      });
    }, 1000);
    return () => {
      window.clearInterval(sweep);
      typingChannel.current = null;
      void supabase.removeChannel(ch);
    };
  }, [channel.id, me]);

  const lastTyped = useRef(0);
  const announceTyping = (at: number) => {
    if (at - lastTyped.current < 2000) return;
    lastTyped.current = at;
    void typingChannel.current?.send({ type: "broadcast", event: "typing", payload: { userId: me } });
  };

  const typers = [...typing.keys()].map((id) => people[id]?.name.split(" ")[0] ?? "Someone");
  const typingText =
    typers.length === 0 ? "" : typers.length === 1 ? `${typers[0]} is typing…` : `${typers.slice(0, -1).join(", ")} and ${typers.at(-1)} are typing…`;

  const mentionable = (data?.mentionable ?? []).map((id) => people[id]).filter((p): p is ChatPerson => Boolean(p));
  const here = data ? [me, ...data.mentionable] : [];
  const nameOf = (id: string) => people[id]?.name;

  const [muting, startMuting] = useTransition();
  const toggleMute = () =>
    startMuting(async () => {
      const result = await setChannelMuted({ orgSlug, channelId: channel.id, muted: !muted });
      if (result.ok) {
        setMuted(!muted);
        onChanged();
      }
    });

  const send = async (text: string, files: File[]) => {
    atBottom.current = true;
    const sent: { path: string; name: string }[] = [];
    for (const file of files) {
      const mimeType = mimeTypeFor(file.name, file.type);
      const ticket = await requestChatUpload({ orgSlug, channelId: channel.id, fileName: file.name, size: file.size, mimeType });
      if (!ticket.ok) return { ok: false as const, error: `${file.name}: ${ticket.error}` };
      const body = file.type === mimeType ? file : new File([file], file.name, { type: mimeType, lastModified: file.lastModified });
      const { error: upload } = await createClient().storage.from("documents").uploadToSignedUrl(ticket.path, ticket.token, body);
      if (upload) return { ok: false as const, error: `${file.name} didn't upload. Check your connection and try again.` };
      sent.push({ path: ticket.path, name: file.name });
    }
    const result = await sendMessage({ orgSlug, channelId: channel.id, body: text, files: sent });
    if (result.ok) void load();
    return result;
  };

  const today = localDay(0);
  const yesterday = localDay(-1);
  const title = channel.title;
  const count = channel.memberCount;

  return (
    <div className="flex min-h-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-2 border-b border-rule px-4 py-3">
          {openHref ? null : (
            <button type="button" onClick={onBack} aria-label="All conversations" className="inline-flex size-10 items-center justify-center rounded-md hover:bg-alt md:hidden">
              <ArrowLeft aria-hidden className="size-5" />
            </button>
          )}
          <ChannelMark channel={channel} people={people} />
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-heading text-lg leading-tight font-bold">{title}</h2>
            <p className="text-xs text-ink-muted">
              {channel.kind === "direct" ? <PresenceBadge userId={channel.otherUserId} /> : `${count} ${count === 1 ? "person" : "people"}`}
            </p>
          </div>
          <button
            type="button"
            aria-pressed={muted}
            aria-busy={muting}
            disabled={muting}
            onClick={toggleMute}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-rule px-3 font-heading text-sm font-semibold hover:border-ink-muted"
          >
            {muted ? <BellOff aria-hidden className="size-4" /> : <Bell aria-hidden className="size-4" />}
            {muted ? "Muted" : "Mute"}
          </button>
          {openHref ? (
            <Link
              href={openHref}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-rule px-3 font-heading text-sm font-semibold hover:border-ink-muted"
            >
              Open in Chat
            </Link>
          ) : (
            <button
              type="button"
              aria-pressed={showPeople}
              onClick={onTogglePeople}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-rule px-3 font-heading text-sm font-semibold hover:border-ink-muted xl:hidden"
            >
              <Users aria-hidden className="size-4" />
              People
            </button>
          )}
        </header>

        <div
          ref={scrollRef}
          className="min-h-0 flex-1 overflow-y-auto px-4 py-4"
          onScroll={(e) => {
            const el = e.currentTarget;
            atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
          }}
        >
          {error ? <p className="text-sm text-bad-ink">{error}</p> : null}
          {data === null && !error ? <p className="text-sm text-ink-muted">Loading…</p> : null}
          {data ? (
            <>
              <p className="pb-3 text-center text-xs text-ink-muted">
                {data.more
                  ? "Showing the latest 100 messages."
                  : channel.kind === "project"
                    ? "This is where your history here starts."
                    : "This is the start of the conversation."}
              </p>
              <div role="log" aria-live="polite" aria-label={`Messages in ${channel.title}`}>
                {data.messages.length === 0 ? <p className="text-sm text-ink-muted">No messages yet. Say hello.</p> : null}
                <ol className="flex flex-col gap-3">
                  {data.messages.map((m, i) => (
                    <MessageRow
                      key={m.id}
                      m={m}
                      me={me}
                      people={people}
                      dayText={m.day !== data.messages[i - 1]?.day ? dayLabel(m.day, today, yesterday) : null}
                      isFirstNew={m.id === firstNew}
                      editing={editing === m.id}
                      onEdit={() => setEditing(m.id)}
                      editor={
                        <Composer
                          mentionable={mentionable}
                          initial={fromTokens(m.body, nameOf)}
                          label="Edit your message"
                          submitLabel="Save"
                          onCancel={() => setEditing(null)}
                          onSubmit={async (text) => {
                            const result = await editMessage({ messageId: m.id, body: text });
                            if (result.ok) {
                              setEditing(null);
                              void load();
                            }
                            return result;
                          }}
                        />
                      }
                      onDelete={async () => {
                        if (!window.confirm("Delete this message? Others will see “message deleted”.")) return;
                        const result = await deleteMessage({ messageId: m.id });
                        if (result.ok) void load();
                      }}
                    />
                  ))}
                </ol>
              </div>
            </>
          ) : null}
        </div>

        <p aria-live="polite" className="min-h-5 px-4 text-xs text-ink-muted italic" data-typing>
          {typingText}
        </p>
        <div className="border-t border-rule px-4 py-3">
          {data && !data.canPost ? (
            <p className="text-sm text-ink-muted">You can read this conversation. Viewers can&apos;t post.</p>
          ) : canPost ? (
            <Composer
              mentionable={mentionable}
              label={`Message ${channel.kind === "direct" ? channel.title : `#${channel.title}`}`}
              submitLabel="Send message"
              onTyping={() => announceTyping(performance.now())}
              allowFiles
              emoji
              onSubmit={send}
            />
          ) : (
            <p className="text-sm text-ink-muted">You can read this conversation. Viewers can&apos;t post.</p>
          )}
        </div>
      </div>

      {openHref ? null : (
        <PeoplePanel
          orgSlug={orgSlug}
          channel={channel}
          me={me}
          people={people}
          here={here}
          canManage={Boolean(data?.canManage)}
          className={showPeople ? "flex" : "hidden xl:flex"}
          onChanged={() => {
            void load();
            onChanged();
          }}
          onGone={onGone}
        />
      )}
    </div>
  );
}

/**
 * A program's own chat channel inside its page (D125): the same conversation
 * as under Chat, so people can talk without leaving the program.
 */
export function ProgramChat({
  orgSlug,
  channel,
  me,
  people,
  canPost,
}: {
  orgSlug: string;
  channel: ChatChannel;
  me: string;
  people: Record<string, ChatPerson>;
  canPost: boolean;
}) {
  const chat = useChat();
  return (
    <div className="flex h-[30rem] overflow-hidden rounded-xl border border-rule">
      <Conversation
        orgSlug={orgSlug}
        channel={channel}
        me={me}
        people={people}
        canPost={canPost}
        showPeople={false}
        onTogglePeople={() => {}}
        onBack={() => {}}
        onChanged={chat.refreshUnread}
        onGone={() => {}}
        version={chat.version}
        openHref={`/${orgSlug}/chat?c=${channel.id}`}
      />
    </div>
  );
}

function MessageRow({
  m,
  me,
  people,
  dayText,
  isFirstNew,
  editing,
  editor,
  onEdit,
  onDelete,
}: {
  m: ChatMessage;
  me: string;
  people: Record<string, ChatPerson>;
  dayText: string | null;
  isFirstNew: boolean;
  editing: boolean;
  editor: ReactNode;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const sender = m.senderId ? people[m.senderId] : undefined;
  const name = sender?.name ?? "Someone who left";
  const mine = m.senderId === me;
  return (
    <>
      {dayText ? (
        <li role="separator" aria-label={dayText} className="flex items-center gap-3 py-1 text-xs font-semibold text-ink-muted">
          <span aria-hidden className="h-px flex-1 bg-rule" />
          <span aria-hidden>{dayText}</span>
          <span aria-hidden className="h-px flex-1 bg-rule" />
        </li>
      ) : null}
      {isFirstNew ? (
        <li role="separator" aria-label="New messages" data-new-divider className="flex items-center gap-3 py-1 font-heading text-xs font-bold text-accent">
          <span aria-hidden className="h-px flex-1 bg-accent" />
          <span aria-hidden>New messages</span>
          <span aria-hidden className="h-px flex-1 bg-accent" />
        </li>
      ) : null}
      <li className="group flex gap-2.5" data-message={m.id}>
        <Avatar name={name} initials={sender?.initials ?? "?"} photoUrl={sender?.photoUrl ?? null} size="sm" />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            {sender ? (
              <Link href={sender.href} className="truncate font-heading text-sm font-bold hover:underline">
                {name}
              </Link>
            ) : (
              <span className="truncate font-heading text-sm font-bold">{name}</span>
            )}
            <time dateTime={m.createdAt} title={m.fullTime} className="shrink-0 text-xs text-ink-muted tabular-nums">
              {m.time}
            </time>
          </div>
          {m.deleted ? (
            <p className="text-sm text-ink-muted italic">message deleted</p>
          ) : editing ? (
            editor
          ) : (
            <>
              <MessageBody body={m.body} people={people} />
              {m.edited ? <span className="text-xs text-ink-muted">(edited)</span> : null}
              <Attachments files={m.attachments} />
            </>
          )}
          {mine && !m.deleted && !editing ? (
            <div className="mt-0.5 flex gap-1 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 focus-within:opacity-100">
              <button type="button" onClick={onEdit} className="inline-flex items-center gap-1 rounded px-1 text-xs text-ink-muted hover:text-ink">
                <Pencil aria-hidden className="size-3" />
                Edit<span className="sr-only"> your message from {m.time}</span>
              </button>
              <button type="button" onClick={onDelete} className="inline-flex items-center gap-1 rounded px-1 text-xs text-ink-muted hover:text-bad-ink">
                <Trash2 aria-hidden className="size-3" />
                Delete<span className="sr-only"> your message from {m.time}</span>
              </button>
            </div>
          ) : null}
        </div>
      </li>
    </>
  );
}

// The people panel ----------------------------------------------------------------------------------

function PeoplePanel({
  orgSlug,
  channel,
  me,
  people,
  here,
  canManage,
  className,
  onChanged,
  onGone,
}: {
  orgSlug: string;
  channel: ChatChannel;
  me: string;
  people: Record<string, ChatPerson>;
  here: string[];
  canManage: boolean;
  className: string;
  onChanged: () => void;
  onGone: () => void;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const isTeam = channel.kind === "team";
  const onTeam = isTeam && here.includes(me) && channel.joined;
  const sorted = [...new Set(here)]
    .map((id) => people[id])
    .filter((p): p is ChatPerson => Boolean(p))
    .sort((a, b) => (a.userId === me ? -1 : b.userId === me ? 1 : a.name.localeCompare(b.name)));

  const run = (fn: () => Promise<{ ok: true } | { ok: false; error: string }>, after?: () => void) =>
    start(async () => {
      const result = await fn();
      if (result.ok) {
        setError(null);
        (after ?? onChanged)();
      } else setError(result.error);
    });

  return (
    <aside aria-labelledby="chat-people" className={`w-72 shrink-0 flex-col border-l border-rule bg-canvas ${className}`} aria-busy={pending}>
      <div className="flex items-center justify-between gap-2 border-b border-rule px-4 py-3">
        <h2 id="chat-people" className="font-heading font-bold">
          People <span className="font-normal text-ink-muted">({sorted.length})</span>
        </h2>
        {isTeam && canManage ? <AddPeopleButton orgSlug={orgSlug} channelId={channel.id} people={people} here={new Set(here)} onAdded={onChanged} /> : null}
      </div>
      {error ? (
        <p role="alert" className="px-4 pt-2 text-sm text-bad-ink">
          {error}
        </p>
      ) : null}
      <ul className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
        {sorted.map((p) => (
          <li key={p.userId} className="flex min-h-11 items-center gap-2 rounded-lg px-2 py-1 hover:bg-alt">
            <Avatar name={p.name} initials={p.initials} photoUrl={p.photoUrl} size="xs" />
            <span className="min-w-0 flex-1">
              <Link href={p.href} className="block truncate text-sm hover:underline">
                {p.name}
                {p.userId === me ? <span className="text-ink-muted"> (you)</span> : null}
              </Link>
              <PresenceBadge userId={p.userId} />
            </span>
            {isTeam && canManage && p.userId !== me ? (
              <button
                type="button"
                aria-label={`Take ${p.name} off the team`}
                onClick={() => run(() => removeTeamMember({ channelId: channel.id, userId: p.userId }))}
                className="inline-flex size-8 items-center justify-center rounded-md text-ink-muted hover:bg-canvas hover:text-bad-ink"
              >
                <X aria-hidden className="size-4" />
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      {isTeam ? (
        <div className="flex flex-col gap-2 border-t border-rule px-4 py-3">
          {canManage ? <RenameTeamButton channelId={channel.id} name={channel.title} onDone={onChanged} /> : null}
          {onTeam ? (
            <Button variant="secondary" size="sm" onClick={() => run(() => removeTeamMember({ channelId: channel.id, userId: me }), onGone)}>
              <LogOut aria-hidden className="size-4" />
              Leave team
            </Button>
          ) : null}
          {canManage ? (
            <Button
              variant="danger"
              size="sm"
              onClick={() => {
                if (!window.confirm(`Delete ${channel.title}? Its messages and files go with it.`)) return;
                run(() => deleteTeam({ channelId: channel.id }), onGone);
              }}
            >
              <Trash2 aria-hidden className="size-4" />
              Delete team
            </Button>
          ) : null}
        </div>
      ) : null}
    </aside>
  );
}

function AddPeopleButton({
  orgSlug,
  channelId,
  people,
  here,
  onAdded,
}: {
  orgSlug: string;
  channelId: string;
  people: Record<string, ChatPerson>;
  here: Set<string>;
  onAdded: () => void;
}) {
  return (
    <DialogButton variant="ghost" size="sm" className="text-accent" label="Add people" icon={<Plus aria-hidden className="size-4" />} title="Add people to the team">
      {(close) => <AddPeopleForm orgSlug={orgSlug} channelId={channelId} people={people} here={here} onDone={() => (close(), onAdded())} />}
    </DialogButton>
  );
}

function AddPeopleForm({
  orgSlug,
  channelId,
  people,
  here,
  onDone,
}: {
  orgSlug: string;
  channelId: string;
  people: Record<string, ChatPerson>;
  here: Set<string>;
  onDone: () => void;
}) {
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const result = await addTeamMembers({ orgSlug, channelId, userIds: [...chosen] });
          if (result.ok) onDone();
          else setError(result.error);
        });
      }}
    >
      <PeoplePicker people={people} exclude={here} chosen={chosen} onChange={setChosen} legend="Who to add" />
      {error ? (
        <p role="alert" className="text-sm font-semibold text-bad-ink">
          {error}
        </p>
      ) : null}
      <Button type="submit" disabled={pending || chosen.size === 0} aria-busy={pending} className="self-start">
        Add {chosen.size || ""} {chosen.size === 1 ? "person" : "people"}
      </Button>
    </form>
  );
}

function RenameTeamButton({ channelId, name, onDone }: { channelId: string; name: string; onDone: () => void }) {
  return (
    <DialogButton variant="secondary" size="sm" label="Rename team" icon={<Pencil aria-hidden className="size-4" />} title="Rename team">
      {(close) => <RenameTeamForm channelId={channelId} name={name} onDone={() => (close(), onDone())} />}
    </DialogButton>
  );
}

function RenameTeamForm({ channelId, name, onDone }: { channelId: string; name: string; onDone: () => void }) {
  const [value, setValue] = useState(name);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const result = await renameTeam({ channelId, name: value });
          if (result.ok) onDone();
          else setError(result.error);
        });
      }}
    >
      <Field label="Name" htmlFor="team-rename" error={error ?? undefined}>
        <Input id="team-rename" value={value} onChange={(e) => setValue(e.target.value)} maxLength={60} required invalid={Boolean(error)} autoFocus />
      </Field>
      <Button type="submit" disabled={pending} aria-busy={pending} className="self-start">
        Save
      </Button>
    </form>
  );
}
