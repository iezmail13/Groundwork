"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";

export type Pill = { label: string; href: string; active: boolean; icon?: ReactNode };

/**
 * Pill filters (D119): the chosen one is filled ink, the rest
 * outlined. They are links, so the filter lives in the address.
 *
 * A clicked pill fills at once, before the server has answered, so switching
 * views never looks stuck (D129). The page's answer then takes over.
 */
export function FilterPills({ label, pills }: { label: string; pills: Pill[] }) {
  const [clicked, setClicked] = useState<string | null>(null);
  // a fresh answer from the server: show what it says is chosen
  const [seen, setSeen] = useState(pills);
  if (seen !== pills) {
    setSeen(pills);
    setClicked(null);
  }
  return (
    <nav aria-label={label} className="flex flex-wrap gap-2.5">
      {pills.map((pill) => {
        const active = clicked === null ? pill.active : clicked === pill.href;
        return (
          <Link
            key={pill.href}
            href={pill.href}
            aria-current={active ? "true" : undefined}
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
              setClicked(pill.href);
            }}
            className={`inline-flex h-11 items-center gap-2 rounded-full border px-5 font-heading font-bold transition-[transform,border-color] hover:-translate-y-px ${
              active ? "border-ink bg-ink text-canvas" : "border-rule text-ink-muted hover:border-ink-muted hover:text-ink"
            }`}
          >
            {pill.icon}
            {pill.label}
          </Link>
        );
      })}
    </nav>
  );
}
