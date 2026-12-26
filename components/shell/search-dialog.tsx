"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { FileText, FolderKanban, ListChecks, Search, UserRound, X, type IconType } from "@/components/ui/icons";
import { searchEverything, type SearchHit } from "@/app/[orgSlug]/search/actions";
import { useT } from "@/lib/terminology/context";

/**
 * Search (D119, D126). On wide screens the top bar's field is the search box
 * itself: results drop down under it as the viewer types. On a phone the
 * icon opens one search field over the page. Programs, tasks, documents and
 * people are searched, filtered by RLS. Ctrl K (or ⌘K) goes to the field
 * from anywhere; arrow keys move through the results and Enter opens one.
 */
export function SearchButton({ orgSlug, compact = false }: { orgSlug: string; compact?: boolean }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const placeholder = searchPlaceholder(t);

  useEffect(() => {
    if (!compact) return;
    const onKey = (e: KeyboardEvent) => {
      // the wide field answers Ctrl K itself; this only matters while it's hidden
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && window.matchMedia("(max-width: 899px)").matches) {
        e.preventDefault();
        setOpen(true);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [compact]);

  if (!compact) return <SearchBox orgSlug={orgSlug} placeholder={placeholder} />;

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label="Search"
        className="inline-flex size-10 items-center justify-center rounded-lg border border-rule hover:border-ink-muted"
      >
        <Search aria-hidden className="size-5 shrink-0" />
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

function searchPlaceholder(t: ReturnType<typeof useT>) {
  return `Search ${t("project", "other").toLowerCase()}, ${t("task", "other").toLowerCase()}, files and people`;
}

/** What a query finds, fetched a moment after the viewer stops typing. */
function useSearch(orgSlug: string) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [active, setActive] = useState(0);
  const [searched, setSearched] = useState("");
  const [pending, startTransition] = useTransition();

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
  const onKeyDown = (e: React.KeyboardEvent, go: (hit: SearchHit | undefined) => void) => {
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
  };
  return { q, setQ, shown, active, setActive, searched, pending, onKeyDown };
}

/** The top bar's own search field, with its results dropping down beneath it. */
function SearchBox({ orgSlug, placeholder }: { orgSlug: string; placeholder: string }) {
  const router = useRouter();
  const search = useSearch(orgSlug);
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && inputRef.current?.offsetParent) {
        e.preventDefault();
        inputRef.current.focus();
        inputRef.current.select();
        setOpen(true);
      }
    };
    const onPointer = (e: PointerEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, []);

  const go = (hit: SearchHit | undefined) => {
    if (!hit) return;
    setOpen(false);
    search.setQ("");
    inputRef.current?.blur();
    router.push(hit.href);
  };
  const showing = open && search.q.trim().length > 0;

  return (
    <div
      ref={boxRef}
      className="relative w-full max-w-[34rem]"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false);
      }}
    >
      <div className="flex h-11 items-center gap-3 rounded-xl border border-rule bg-alt px-4 text-ink-muted transition-colors focus-within:border-accent hover:border-ink-muted">
        <Search aria-hidden className="size-5 shrink-0" />
        <input
          ref={inputRef}
          type="search"
          role="combobox"
          aria-expanded={showing && search.shown.length > 0}
          aria-controls={listId}
          aria-activedescendant={showing && search.shown[search.active] ? `${listId}-${search.active}` : undefined}
          aria-keyshortcuts="Control+K Meta+K"
          aria-label={placeholder}
          placeholder={placeholder}
          value={search.q}
          maxLength={80}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            search.setQ(e.target.value);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              if (search.q) search.setQ("");
              else inputRef.current?.blur();
              setOpen(false);
              return;
            }
            search.onKeyDown(e, go);
          }}
          className="h-full min-w-0 flex-1 bg-transparent text-ink outline-none placeholder:text-ink-muted"
        />
        <kbd className="shrink-0 rounded-md border border-rule bg-canvas px-1.5 py-0.5 font-sans text-xs">Ctrl K</kbd>
      </div>
      {showing ? (
        <div className="absolute inset-x-0 top-full z-40 mt-2 max-h-[60vh] overflow-y-auto rounded-xl border border-rule bg-canvas p-2 text-ink">
          <Results search={search} listId={listId} go={go} />
        </div>
      ) : null}
    </div>
  );
}

const KIND_ICON: Record<SearchHit["kind"], IconType> = {
  project: FolderKanban,
  task: ListChecks,
  document: FileText,
  person: UserRound,
};

function SearchDialog({ orgSlug, placeholder, onClose }: { orgSlug: string; placeholder: string; onClose: () => void }) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const search = useSearch(orgSlug);
  const listId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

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
          aria-expanded={search.shown.length > 0}
          aria-controls={listId}
          aria-activedescendant={search.shown[search.active] ? `${listId}-${search.active}` : undefined}
          aria-label={placeholder}
          placeholder={placeholder}
          value={search.q}
          maxLength={80}
          onChange={(e) => search.setQ(e.target.value)}
          onKeyDown={(e) => search.onKeyDown(e, go)}
          className="h-14 min-w-0 flex-1 bg-transparent text-lg outline-none placeholder:text-ink-muted"
        />
        <button type="button" onClick={onClose} aria-label="Close search" className="inline-flex size-9 items-center justify-center rounded-md hover:bg-alt">
          <X aria-hidden className="size-4" />
        </button>
      </div>
      <div className="max-h-[60vh] overflow-y-auto p-2">
        <Results search={search} listId={listId} go={go} />
      </div>
    </dialog>
  );
}

function Results({
  search,
  listId,
  go,
}: {
  search: ReturnType<typeof useSearch>;
  listId: string;
  go: (hit: SearchHit | undefined) => void;
}) {
  const t = useT();
  const { q, shown, active, setActive, searched, pending } = search;
  const group: Record<SearchHit["kind"], string> = {
    project: t("project", "other"),
    task: t("task", "other"),
    document: t("document", "other"),
    person: "People",
  };
  return (
    <div aria-busy={pending}>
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
                  // keep focus in the field so the list stays open until the click lands
                  onMouseDown={(e) => e.preventDefault()}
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
  );
}
