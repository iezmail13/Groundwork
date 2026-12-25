"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { Mail, UserRound } from "@/components/ui/icons";
import { Avatar } from "@/components/people/avatar";
import { PresenceBadge } from "@/components/people/presence";
import { MessageButton } from "@/components/chat/message-button";

export type PeekPerson = {
  userId: string;
  name: string;
  initials: string;
  photoUrl: string | null;
  title: string | null;
  email: string;
  /** Their role here, in the org's words. */
  role: string;
};

/** Where the card sits against the window, and whether it opened above the name. */
type Placement = { top?: number; bottom?: number; left: number; above: boolean };

function placeBy(name: DOMRect, above: boolean): Placement {
  const left = Math.max(8, Math.min(name.left, window.innerWidth - 336));
  return above ? { bottom: window.innerHeight - name.top + 8, left, above } : { top: name.bottom + 8, left, above };
}

/**
 * A person's name that opens a short profile card where they appear (D112):
 * photo, title, online status, email, their role here, a message button and a
 * link to the full profile. No trip to Settings needed.
 */
export function ProfilePeek({ person, href, isYou }: { person: PeekPerson; href: string; isYou: boolean }) {
  const [open, setOpen] = useState(false);
  // placed against the window, so a scrolling table around the name can't clip it
  const [at, setAt] = useState<Placement | null>(null);
  const cardId = useId();
  const headingId = useId();
  const wrapRef = useRef<HTMLSpanElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    const onPointer = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    // The card follows the name when the page or a table scrolls, and closes
    // once the name has left the screen. It never closes just because a scroll
    // event arrived: one can land right after the click that opened it (a
    // scroll into view, or momentum scrolling), whatever order they come in.
    let frame = 0;
    const onMove = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const r = buttonRef.current?.getBoundingClientRect();
        if (!r || r.bottom < 0 || r.top > window.innerHeight || r.right < 0 || r.left > window.innerWidth) setOpen(false);
        else setAt((now) => (now ? placeBy(r, now.above) : now));
      });
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
      cancelAnimationFrame(frame);
    };
  }, [open]);

  return (
    <span ref={wrapRef} className="relative inline-flex">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={cardId}
        onClick={() => {
          const r = buttonRef.current?.getBoundingClientRect();
          // opens above the name when there isn't room for the card below it
          if (r) setAt(placeBy(r, window.innerHeight - r.bottom < 280));
          setOpen(!open);
        }}
        className="inline-flex items-center gap-2 rounded-md text-left font-semibold hover:underline"
      >
        <Avatar name={person.name} initials={person.initials} photoUrl={person.photoUrl} size="sm" />
        <span>{person.name}</span>
        <span className="sr-only">: show profile</span>
      </button>
      {open && at ? (
        <span
          id={cardId}
          role="dialog"
          aria-labelledby={headingId}
          style={{ top: at.top, bottom: at.bottom, left: at.left }}
          className="fixed z-40 flex w-[min(20rem,calc(100vw-1rem))] flex-col gap-3 rounded-lg border border-rule bg-canvas p-4 font-normal"
        >
          <span className="flex items-center gap-3">
            <Avatar name={person.name} initials={person.initials} photoUrl={person.photoUrl} size="lg" />
            <span className="flex min-w-0 flex-col gap-0.5">
              <span id={headingId} className="truncate font-heading text-base font-bold">
                {person.name}
              </span>
              {person.title ? <span className="truncate text-sm text-ink-muted">{person.title}</span> : null}
              <PresenceBadge userId={person.userId} />
            </span>
          </span>
          <span className="flex flex-col gap-1 border-t border-rule pt-3 text-sm">
            <span>
              <span className="text-ink-muted">Role here: </span>
              <span className="font-semibold">{person.role}</span>
            </span>
            <a href={`mailto:${person.email}`} className="inline-flex items-center gap-1.5 text-accent hover:underline">
              <Mail aria-hidden className="size-4" />
              {person.email}
            </a>
          </span>
          <span className="flex flex-wrap gap-2">
            {isYou ? null : <MessageButton userId={person.userId} name={person.name} />}
            <Link href={href} className="inline-flex items-center gap-1.5 rounded-md border border-rule px-3 py-2 font-heading text-sm font-semibold hover:bg-alt">
              <UserRound aria-hidden className="size-4" />
              Full profile
            </Link>
          </span>
        </span>
      ) : null}
    </span>
  );
}
