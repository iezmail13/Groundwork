"use client";

import { createContext, Suspense, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { PaperclipIcon, Send, SmileyIcon, X } from "@/components/ui/icons";
import { createClient } from "@/lib/supabase/client";
import { Avatar } from "@/components/people/avatar";
import { PresenceBadge } from "@/components/people/presence";
import { MAX_MESSAGE_LENGTH, mentionAt, splitMentions, toTokens, type Picked } from "@/lib/chat-text";
import type { ChatPerson } from "@/lib/chat";
import { ACCEPT_ATTRIBUTE, MAX_UPLOAD_BYTES } from "@/lib/validation";
import { chatUnread, openDirect } from "@/app/[orgSlug]/chat/actions";

// Chat (D106, D119): a full-screen workspace at /chat. This module holds what
// the rest of the app shares: the live unread count, a way to open a
// conversation from anywhere, the message text renderer and the composer.
// Conversations refresh live: the database signals a private Realtime topic
// per conversation and per person; typing is a broadcast, not Presence.

type ChatApi = {
  unread: number;
  /** Opens the workspace, on a conversation if given. */
  open: (channelId?: string) => void;
  openDirectWith: (userId: string) => void;
  refreshUnread: () => void;
  /** Bumps when any of the viewer's conversations has news. */
  version: number;
};

const ChatContext = createContext<ChatApi | null>(null);

export function useChat(): ChatApi {
  const ctx = useContext(ChatContext);
  if (!ctx) throw new Error("useChat needs a ChatProvider");
  return ctx;
}

/** Subscribes to private broadcast topics and calls back on each event. */
export function useBroadcast(topics: string[], onEvent: (topic: string, event: string, payload: Record<string, unknown>) => void) {
  const handler = useRef(onEvent);
  useEffect(() => {
    handler.current = onEvent;
  });
  const key = topics.join("|");
  useEffect(() => {
    if (!key) return;
    const supabase = createClient();
    const channels = key.split("|").map((topic) => {
      const ch = supabase.channel(topic, { config: { private: true } });
      ch.on("broadcast", { event: "*" }, (msg) => handler.current(topic, msg.event, (msg.payload ?? {}) as Record<string, unknown>));
      return ch;
    });
    let cancelled = false;
    void (async () => {
      await supabase.realtime.setAuth();
      if (cancelled) return;
      for (const ch of channels) ch.subscribe();
    })();
    return () => {
      cancelled = true;
      for (const ch of channels) void supabase.removeChannel(ch);
    };
  }, [key]);
}

export function ChatProvider({
  orgSlug,
  userId,
  initialUnread,
  children,
}: {
  orgSlug: string;
  userId: string;
  initialUnread: number;
  children: ReactNode;
}) {
  const router = useRouter();
  const [unread, setUnread] = useState(initialUnread);
  const [version, setVersion] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refreshUnread = useCallback(async () => {
    const n = await chatUnread({ orgSlug });
    if (n !== null) setUnread(n);
  }, [orgSlug]);

  // news in any of my conversations: refresh the count (and an open workspace)
  useBroadcast([`user:${userId}:chat`], () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      void refreshUnread();
      setVersion((v) => v + 1);
    }, 300);
  });

  const open = useCallback(
    (id?: string) => router.push(`/${orgSlug}/chat${id ? `?c=${id}` : ""}`),
    [router, orgSlug],
  );

  const api = useMemo<ChatApi>(
    () => ({
      unread,
      version,
      open,
      openDirectWith: (other) => {
        void (async () => {
          const result = await openDirect({ orgSlug, userId: other });
          if (result.ok) open(result.channelId);
        })();
      },
      refreshUnread: () => void refreshUnread(),
    }),
    [unread, version, open, orgSlug, refreshUnread],
  );

  return (
    <ChatContext.Provider value={api}>
      {children}
      <Suspense fallback={null}>
        <OpenFromUrl onOpen={open} />
      </Suspense>
    </ChatContext.Provider>
  );
}

/** A notification links to ?chat=<conversation> on any page: take it to the workspace. */
function OpenFromUrl({ onOpen }: { onOpen: (channelId?: string) => void }) {
  const params = useSearchParams();
  const pathname = usePathname();
  const target = params.get("chat");
  useEffect(() => {
    if (!target) return;
    onOpen(/^[0-9a-f-]{36}$/.test(target) ? target : undefined);
  }, [target, onOpen, pathname]);
  return null;
}

export function UnreadBadge({ n, muted }: { n: number; muted: boolean }) {
  if (n === 0) return null;
  return (
    <span
      className={`inline-flex min-w-5 items-center justify-center rounded-full px-1.5 font-heading text-xs font-bold ${
        muted ? "border border-ink-muted text-ink-muted" : "bg-accent text-on-accent"
      }`}
    >
      {n}
      <span className="sr-only"> unread</span>
    </span>
  );
}

export function MessageBody({ body, people }: { body: string; people: Record<string, ChatPerson> }) {
  return (
    <p className="text-sm break-words whitespace-pre-wrap">
      {splitMentions(body).map((s, i) =>
        s.kind === "text" ? (
          <span key={i}>{s.text}</span>
        ) : people[s.userId] ? (
          <Link key={i} href={people[s.userId]!.href} className="rounded bg-accent-tint px-0.5 font-semibold text-accent hover:underline">
            @{people[s.userId]!.name}
          </Link>
        ) : (
          <span key={i} className="font-semibold">
            @someone
          </span>
        ),
      )}
    </p>
  );
}

const EMOJI = ["👍", "🙌", "🎉", "❤️", "😀", "😂", "🙏", "👏", "✅", "👀", "💡", "📌", "🔥", "🤔", "🙂", "☕"];

/**
 * A text box with an @mention picker. Enter sends; Shift+Enter starts a new
 * line. With `allowFiles` it gains an attach button and sends files along;
 * with `emoji`, a small emoji picker that inserts at the caret.
 */
export function Composer({
  mentionable,
  label,
  submitLabel,
  initial,
  onSubmit,
  onCancel,
  onTyping,
  rows = 2,
  allowFiles = false,
  emoji = false,
}: {
  mentionable: ChatPerson[];
  label: string;
  submitLabel: string;
  initial?: { text: string; picked: Picked[] };
  onSubmit: (tokens: string, files: File[]) => Promise<{ ok: true } | { ok: false; error: string }>;
  onCancel?: () => void;
  onTyping?: () => void;
  rows?: number;
  allowFiles?: boolean;
  emoji?: boolean;
}) {
  const [files, setFiles] = useState<File[]>([]);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const emojiId = useId();
  const [text, setText] = useState(initial?.text ?? "");
  const [picked, setPicked] = useState<Picked[]>(initial?.picked ?? []);
  const [mention, setMention] = useState<{ start: number; query: string } | null>(null);
  const [active, setActive] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const ref = useRef<HTMLTextAreaElement>(null);
  const listId = useId();
  const inputId = useId();

  const matches = useMemo(
    () =>
      mention
        ? mentionable.filter((p) => p.name.toLowerCase().includes(mention.query.toLowerCase())).slice(0, 6)
        : [],
    [mention, mentionable],
  );

  const pick = (p: ChatPerson) => {
    if (!mention) return;
    const caret = ref.current?.selectionStart ?? text.length;
    const next = `${text.slice(0, mention.start)}@${p.name} ${text.slice(caret)}`;
    setText(next);
    setPicked((list) => (list.some((x) => x.userId === p.userId) ? list : [...list, { userId: p.userId, name: p.name }]));
    setMention(null);
    requestAnimationFrame(() => {
      const at = mention.start + p.name.length + 2;
      ref.current?.focus();
      ref.current?.setSelectionRange(at, at);
    });
  };

  const insertAtCaret = (piece: string) => {
    const el = ref.current;
    const start = el?.selectionStart ?? text.length;
    const end = el?.selectionEnd ?? text.length;
    setText(`${text.slice(0, start)}${piece}${text.slice(end)}`);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + piece.length, start + piece.length);
    });
  };

  const submit = () => {
    const trimmed = text.trim();
    if ((!trimmed && files.length === 0) || pending) return;
    if (trimmed.length > MAX_MESSAGE_LENGTH) {
      setError(`Keep it under ${MAX_MESSAGE_LENGTH} characters.`);
      return;
    }
    start(async () => {
      const result = await onSubmit(toTokens(trimmed, picked), files);
      if (result.ok) {
        setText("");
        setPicked([]);
        setFiles([]);
        setError(null);
      } else setError(result.error);
    });
  };

  const open = mention !== null && matches.length > 0;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="relative flex flex-col gap-1.5"
    >
      {open ? (
        <ul id={listId} role="listbox" aria-label="People to mention" className="absolute bottom-full left-0 z-10 mb-1 w-64 rounded-md border border-rule bg-canvas py-1">
          {matches.map((p, i) => (
            <li
              key={p.userId}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(p);
              }}
              className={`flex cursor-pointer items-center gap-2 px-2.5 py-1.5 text-sm ${i === active ? "bg-accent-tint" : ""}`}
            >
              <Avatar name={p.name} initials={p.initials} photoUrl={p.photoUrl} size="xs" />
              <span className="min-w-0 flex-1 truncate">{p.name}</span>
              <PresenceBadge userId={p.userId} compact />
            </li>
          ))}
        </ul>
      ) : null}
      <label htmlFor={inputId} className="sr-only">
        {label}
      </label>
      {files.length ? (
        <ul aria-label="Files to send" className="flex flex-wrap gap-1.5">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`} className="inline-flex max-w-64 items-center gap-1.5 rounded-full border border-rule py-0.5 pr-1 pl-2.5 text-xs">
              <PaperclipIcon aria-hidden className="size-3.5 shrink-0" />
              <span className="truncate">{f.name}</span>
              <button
                type="button"
                aria-label={`Remove ${f.name}`}
                onClick={() => setFiles((list) => list.filter((_, j) => j !== i))}
                className="inline-flex size-6 items-center justify-center rounded-full hover:bg-alt"
              >
                <X aria-hidden className="size-3" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {emojiOpen ? (
        <div id={emojiId} role="group" aria-label="Emoji" className="absolute bottom-full left-0 z-10 mb-1 grid grid-cols-8 gap-1 rounded-xl border border-rule bg-panel p-2">
          {EMOJI.map((e) => (
            <button
              key={e}
              type="button"
              onClick={() => {
                insertAtCaret(e);
                setEmojiOpen(false);
              }}
              className="inline-flex size-9 items-center justify-center rounded-lg text-lg hover:bg-alt"
            >
              {e}
            </button>
          ))}
        </div>
      ) : null}
      <div className="flex items-end gap-2">
        <textarea
          id={inputId}
          ref={ref}
          rows={rows}
          value={text}
          placeholder={`${label}… (@ to mention)`}
          role="combobox"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-autocomplete="list"
          aria-activedescendant={open ? `${listId}-${active}` : undefined}
          onChange={(e) => {
            setText(e.target.value);
            setMention(mentionAt(e.target.value, e.target.selectionStart));
            setActive(0);
            onTyping?.();
          }}
          onKeyDown={(e) => {
            if (open) {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((i) => (i + 1) % matches.length);
                return;
              }
              if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((i) => (i - 1 + matches.length) % matches.length);
                return;
              }
              if (e.key === "Enter" || e.key === "Tab") {
                e.preventDefault();
                pick(matches[active]!);
                return;
              }
              if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                setMention(null);
                return;
              }
            }
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
            if (e.key === "Escape" && onCancel) {
              e.preventDefault();
              onCancel();
            }
          }}
          className="min-h-10 w-full resize-y rounded-md border border-rule bg-canvas px-2.5 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2"
        />
        {allowFiles ? (
          <>
            <input
              ref={fileRef}
              type="file"
              multiple
              accept={ACCEPT_ATTRIBUTE}
              className="sr-only"
              tabIndex={-1}
              aria-hidden
              onChange={(e) => {
                const picked = [...(e.target.files ?? [])];
                const tooBig = picked.find((f) => f.size > MAX_UPLOAD_BYTES);
                if (tooBig) setError(`${tooBig.name} is over 25 MB.`);
                setFiles((list) => [...list, ...picked.filter((f) => f.size <= MAX_UPLOAD_BYTES)].slice(0, 10));
                e.target.value = "";
              }}
            />
            <button
              type="button"
              aria-label="Attach files"
              title="Attach files"
              onClick={() => fileRef.current?.click()}
              className="inline-flex size-10 shrink-0 items-center justify-center rounded-md border border-rule hover:border-ink-muted"
            >
              <PaperclipIcon aria-hidden className="size-5" />
            </button>
          </>
        ) : null}
        {emoji ? (
          <button
            type="button"
            aria-label="Add an emoji"
            title="Add an emoji"
            aria-expanded={emojiOpen}
            aria-controls={emojiOpen ? emojiId : undefined}
            onClick={() => setEmojiOpen((v) => !v)}
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-md border border-rule hover:border-ink-muted"
          >
            <SmileyIcon aria-hidden className="size-5" />
          </button>
        ) : null}
        <button
          type="submit"
          disabled={pending || (!text.trim() && files.length === 0)}
          aria-busy={pending}
          className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-md bg-accent px-4 font-heading text-sm font-bold text-on-accent disabled:opacity-50"
        >
          <Send aria-hidden className="size-4" />
          {submitLabel}
        </button>
      </div>
      {onCancel ? (
        <button type="button" onClick={onCancel} className="self-start text-xs text-ink-muted hover:underline">
          Cancel
        </button>
      ) : null}
      {error ? (
        <p role="alert" className="text-xs text-bad-ink">
          {error}
        </p>
      ) : null}
    </form>
  );
}
