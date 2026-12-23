"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { FileText, FolderKanban, ListChecks, Search, UserRound, X, type IconType } from "@/components/ui/icons";
import { searchEverything, type SearchHit } from "@/app/[orgSlug]/search/actions";
import { useT } from "@/lib/terminology/context";

/**
 * The search field in the top bar (D119). It opens a dialog that searches
 * programs, tasks, documents and people as the viewer types, with results
 * filtered by RLS. Ctrl K (or ⌘K) opens it from anywhere; arrow keys move
 * through the results and Enter opens one.
 */
export function SearchButton({ orgSlug, compact = false }: { orgSlug: string; compact?: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const placeholder = `Search ${t("project", "other").toLowerCase()}, ${t("task", "other").toLowerCase()}, files and people`;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen(true);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-keyshortcuts="Control+K Meta+K"
        aria-label={compact ? "Search" : undefined}
        className={
          compact
            ? "inline-flex size-10 items-center justify-center rounded-lg border border-rule hover:border-ink-muted"
            : "flex h-11 w-full max-w-[34rem] items-center gap-3 rounded-xl border border-rule bg-alt px-4 text-left text-ink-muted transition-colors hover:border-ink-muted"
        }
      >
        <Search aria-hidden className="size-5 shrink-0" />
        {compact ? null : (
          <>
            <span className="min-w-0 flex-1 truncate">{placeholder}</span>
            <kbd className="shrink-0 rounded-md border border-rule bg-canvas px-1.5 py-0.5 font-sans text-xs">Ctrl K</kbd>
          </>
        )}
      </button>
      {open ? (
        <SearchDialog
          orgSlug={orgSlug}
          placeholder={placeholder}
          onClose={() => {
            setOpen(false);
            buttonRef.current?.focus();
          }}
        />
      ) : null}
    </>
  );
}

const KIND_ICON: Record<SearchHit["kind"], IconType> = {
  project: FolderKanban,
  task: ListChecks,
  document: FileText,
  person: UserRound,
};

function SearchDialog({ orgSlug, placeholder, onClose }: { orgSlug: string; placeholder: string; onClose: () => void }) {
  const t = useT();
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [active, setActive] = useState(0);
  const [searched, setSearched] = useState("");
  const [pending, startTransition] = useTransition();
  const listId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  useEffect(() => {
    const query = q.trim();
    if (query.length < 2) return;
    const timer = window.setTimeout(() => {
      startTransition(async () => {
        const result = await searchEverything({ orgSlug, q: query });
        setHits(result);
        setActive(0);
        setSearched(query);
      });
    }, 180);
    return () => window.clearTimeout(timer);
  }, [q, orgSlug]);

  const shown = q.trim().length < 2 ? [] : hits;
  const group: Record<SearchHit["kind"], string> = {
    project: t("project", "other"),
    task: t("task", "other"),
    document: t("document", "other"),
    person: "People",
  };

  const go = (hit: SearchHit | undefined) => {
    if (!hit) return;
    onClose();
    router.push(hit.href);
  };

  return (
    <dialog
      ref={dialogRef}
      aria-label="Search"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      className="m-0 mx-auto mt-[12vh] w-[min(40rem,calc(100vw-2rem))] max-w-none rounded-xl border border-rule bg-canvas p-0 text-ink backdrop:bg-scrim/50"
    >
      <div className="flex items-center gap-3 border-b border-rule px-4">
        <Search aria-hidden className="size-5 shrink-0 text-ink-muted" />
        <input
          autoFocus
          type="search"
          role="combobox"
          aria-expanded={shown.length > 0}
          aria-controls={listId}
          aria-activedescendant={shown[active] ? `${listId}-${active}` : undefined}
          aria-label={placeholder}
          placeholder={placeholder}
          value={q}
          maxLength={80}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((i) => Math.min(i + 1, shown.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((i) => Math.max(i - 1, 0));
            } else if (e.key === "Enter") {
              e.preventDefault();
              go(shown[active]);
            }
          }}
          className="h-14 min-w-0 flex-1 bg-transparent text-lg outline-none placeholder:text-ink-muted"
        />
        <button type="button" onClick={onClose} aria-label="Close search" className="inline-flex size-9 items-center justify-center rounded-md hover:bg-alt">
          <X aria-hidden className="size-4" />
        </button>
      </div>
      <div className="max-h-[60vh] overflow-y-auto p-2" aria-busy={pending}>
        {q.trim().length < 2 ? (
          <p className="px-3 py-6 text-center text-ink-muted">Type two or more letters to search.</p>
        ) : shown.length === 0 && !pending && searched === q.trim() ? (
          <p className="px-3 py-6 text-center text-ink-muted" role="status">
            Nothing matches “{searched}”.
          </p>
        ) : (
          <ul id={listId} role="listbox" aria-label="Results">
            {shown.map((hit, i) => {
              const Icon = KIND_ICON[hit.kind];
              const first = i === 0 || shown[i - 1]!.kind !== hit.kind;
              return (
                <li key={`${hit.kind}-${hit.id}`} role="presentation">
                  {first ? (
                    <p role="presentation" className="px-3 pt-3 pb-1 font-heading text-xs font-bold tracking-wider text-ink-muted uppercase">
                      {group[hit.kind]}
                    </p>
                  ) : null}
                  <div
                    id={`${listId}-${i}`}
                    role="option"
                    aria-selected={i === active}
                    onMouseEnter={() => setActive(i)}
                    onClick={() => go(hit)}
                    className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 ${i === active ? "bg-accent-tint" : ""}`}
                  >
                    <Icon aria-hidden className={`size-5 shrink-0 ${i === active ? "text-accent" : "text-ink-muted"}`} />
                    <span className="min-w-0 flex-1 truncate font-semibold">{hit.title}</span>
                    {hit.detail ? <span className="shrink-0 truncate text-sm text-ink-muted">{hit.detail}</span> : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <p className="sr-only" role="status">
          {pending ? "Searching" : shown.length ? `${shown.length} results` : ""}
        </p>
      </div>
    </dialog>
  );
}
