"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore, type KeyboardEvent } from "react";
import { Plus, X } from "@/components/ui/icons";
import { Menu, menuItemClass } from "@/components/ui/menu";
import { useT } from "@/lib/terminology/context";
import { sectionColor, sectionKeyOf, sections, type SectionFlags } from "./sections";

/**
 * The browser-style strip of open pages above the top bar (D119). Each tab is
 * a page the person has open; Dashboard is pinned. Going to a page opens or
 * focuses its tab, closing one moves to its neighbour, and the set persists
 * per person and organization in localStorage, so the server stores nothing.
 *
 * Keyboard: it is a tablist with a roving tab stop. Left and Right (Home and
 * End) move between tabs, Enter opens one, and Delete or Backspace closes it.
 */
type OpenTab = { path: string; href: string; title: string };

const MAX_TABS = 12;
const CHANGE = "gw-tabs-change";

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE, onChange);
    window.removeEventListener("storage", onChange);
  };
}

function writeTabs(key: string, tabs: OpenTab[]) {
  localStorage.setItem(key, JSON.stringify(tabs));
  window.dispatchEvent(new Event(CHANGE));
}

/** The saved tabs, keeping only well-formed ones inside this organization. */
function parseTabs(raw: string | null, orgSlug: string): OpenTab[] {
  try {
    const saved = JSON.parse(raw ?? "[]") as unknown;
    if (!Array.isArray(saved)) return [];
    return saved
      .filter((x): x is OpenTab => typeof x?.path === "string" && typeof x?.href === "string" && typeof x?.title === "string")
      .filter((x) => x.path.startsWith(`/${orgSlug}/`) && x.href.startsWith(`/${orgSlug}/`))
      .slice(0, MAX_TABS);
  } catch {
    // a corrupt entry starts afresh
    return [];
  }
}

export function PageTabs({ orgSlug, userId, flags }: { orgSlug: string; userId: string; flags: SectionFlags }) {
  const t = useT();
  const pathname = usePathname();
  const router = useRouter();
  const storageKey = `gw-tabs:${userId}:${orgSlug}`;
  const all = useMemo(() => sections(t, flags), [t, flags]);
  const dashboardPath = `/${orgSlug}/dashboard`;

  const raw = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(storageKey) ?? "[]",
    () => null,
  );
  const loaded = raw !== null;
  const tabs = useMemo(() => parseTabs(raw, orgSlug), [raw, orgSlug]);
  const setTabs = useCallback(
    (update: (prev: OpenTab[]) => OpenTab[]) => {
      const prev = parseTabs(localStorage.getItem(storageKey), orgSlug);
      const next = update(prev);
      if (next !== prev) writeTabs(storageKey, next);
    },
    [storageKey, orgSlug],
  );
  const tabRefs = useRef(new Map<string, HTMLAnchorElement>());

  const sectionOf = useCallback(
    (path: string) => all.find((s) => s.key === sectionKeyOf(path)) ?? all[0]!,
    [all],
  );

  // the page in view opens (or refreshes) its tab; its title comes from the
  // page's own <title>, "Showcase plan · Northside Youth"
  useEffect(() => {
    if (!loaded || pathname === dashboardPath) return;
    const href = `${pathname}${window.location.search}`;
    const read = () => {
      const fromDocument = document.title.split(" · ")[0]?.trim();
      const section = sectionOf(pathname);
      const isSection = pathname === `/${orgSlug}/${section.key}`;
      return isSection || !fromDocument ? section.label : fromDocument;
    };
    // add: open (or refresh) this page's tab; later title updates only
    // refresh it, so a tab closed in the meantime stays closed
    const upsert = (add: boolean) =>
      setTabs((prev) => {
        const title = read();
        const i = prev.findIndex((x) => x.path === pathname);
        if (i >= 0) {
          if (prev[i]!.href === href && prev[i]!.title === title) return prev;
          const next = [...prev];
          next[i] = { path: pathname, href, title };
          return next;
        }
        return add ? [...prev, { path: pathname, href, title }].slice(-MAX_TABS) : prev;
      });
    upsert(true);
    // the title arrives with the page's metadata, a moment after navigation
    const timer = window.setTimeout(() => upsert(false), 400);
    return () => window.clearTimeout(timer);
  }, [pathname, loaded, dashboardPath, orgSlug, sectionOf, setTabs]);

  const list: OpenTab[] = [{ path: dashboardPath, href: dashboardPath, title: all[0]!.label }, ...tabs];
  const activeIndex = Math.max(
    0,
    list.findIndex((x) => x.path === pathname),
  );

  const focusTab = (path: string | undefined) => {
    if (path) window.requestAnimationFrame(() => tabRefs.current.get(path)?.focus());
  };

  const close = (path: string) => {
    const index = list.findIndex((x) => x.path === path);
    if (index <= 0) return;
    const neighbour = list[index + 1] ?? list[index - 1]!;
    setTabs((prev) => prev.filter((x) => x.path !== path));
    if (path === pathname) router.push(neighbour.href);
    focusTab(neighbour.path);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLAnchorElement>, index: number) => {
    const move = (to: number) => {
      e.preventDefault();
      focusTab(list[(to + list.length) % list.length]?.path);
    };
    if (e.key === "ArrowRight") move(index + 1);
    else if (e.key === "ArrowLeft") move(index - 1);
    else if (e.key === "Home") move(0);
    else if (e.key === "End") move(list.length - 1);
    else if ((e.key === "Delete" || e.key === "Backspace") && index > 0) {
      e.preventDefault();
      close(list[index]!.path);
    }
  };

  const picker = all.filter((s) => s.visible);

  return (
    <div className="hidden items-end gap-1 border-b border-rule bg-alt px-3 pt-2 min-[900px]:flex print:hidden">
      <div role="tablist" aria-label="Open pages" className="flex min-w-0 items-end gap-1 overflow-x-auto">
        {list.map((tab, index) => {
          const section = sectionOf(tab.path);
          const Icon = section.icon;
          const active = index === activeIndex;
          const pinned = index === 0;
          return (
            <div
              key={tab.path}
              role="presentation"
              className={`group relative -mb-px flex shrink-0 items-center rounded-t-lg border ${
                active ? "border-rule border-b-canvas bg-canvas" : "border-transparent hover:bg-rail-hover"
              }`}
            >
              <Link
                ref={(el) => {
                  if (el) tabRefs.current.set(tab.path, el);
                  else tabRefs.current.delete(tab.path);
                }}
                href={tab.href}
                role="tab"
                aria-selected={active}
                aria-controls="main"
                tabIndex={active ? 0 : -1}
                onKeyDown={(e) => onKeyDown(e, index)}
                className={`flex max-w-[16rem] items-center gap-2 rounded-t-lg py-2 font-heading text-[0.95rem] pointer-coarse:min-h-11 ${
                  pinned ? "px-4" : "pr-1 pl-4"
                } ${active ? "font-bold text-ink" : "font-medium text-ink-muted hover:text-ink"}`}
              >
                <Icon aria-hidden weight={active ? "fill" : "regular"} className={`size-[1.15rem] shrink-0 ${sectionColor(section.key)}`} />
                <span className="truncate">{tab.title}</span>
              </Link>
              {pinned ? null : (
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => close(tab.path)}
                  aria-label={`Close ${tab.title}`}
                  title={`Close ${tab.title} (Delete)`}
                  className="mr-2 inline-flex size-6 shrink-0 items-center justify-center rounded text-ink-muted hover:bg-rail-hover hover:text-ink pointer-coarse:size-11"
                >
                  <X aria-hidden className="size-3.5" />
                </button>
              )}
            </div>
          );
        })}
      </div>
      <Menu
        placement="bottom"
        buttonLabel="Open a page"
        buttonClassName="mb-1 inline-flex size-8 items-center justify-center rounded-md text-ink-muted hover:bg-rail-hover hover:text-ink pointer-coarse:size-11"
        button={<Plus aria-hidden className="size-5" />}
      >
        {(closeMenu) =>
          picker.map((s) => (
            <Link
              key={s.key}
              role="menuitem"
              href={`/${orgSlug}/${s.key}`}
              className={menuItemClass}
              onClick={closeMenu}
            >
              <s.icon aria-hidden className={`size-4 ${sectionColor(s.key)}`} />
              {s.label}
            </Link>
          ))
        }
      </Menu>
    </div>
  );
}
