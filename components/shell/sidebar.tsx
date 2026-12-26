"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import {
  Check,
  ChevronDown,
  GripVertical,
  LogOut,
  Menu as MenuIcon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RotateCcw,
  Wallet,
  X,
  type IconType,
} from "@/components/ui/icons";
import { useChat } from "@/components/chat/chat";
import { sectionColor, sections } from "@/components/shell/sections";
import { Logo, Wordmark } from "@/components/logo";
import { Menu, menuItemClass } from "@/components/ui/menu";
import { saveSidebarOrder } from "@/app/[orgSlug]/members/actions";
import { useT } from "@/lib/terminology/context";
import { lower } from "@/lib/terminology/t";

export type ShellOrg = { name: string; slug: string };
/** An organization's uploaded logo (D86): signed links to it and its optional dark-mode version. */
export type OrgLogo = { url: string; darkUrl: string | null };
export type SidebarProgram = { id: string; name: string };

type Props = {
  org: ShellOrg;
  logo: OrgLogo | null;
  /** The viewer's controls (theme toggle), shown in the small-screen top bar. */
  mobileActions: ReactNode;
  orgs: ShellOrg[];
  user: { name: string; email: string; initials: string };
  /** The active programs the viewer can see, A to Z. */
  programs: SidebarProgram[];
  /** The viewer manages a participant roster somewhere (or could, as owner or manager). */
  showAttendance: boolean;
  /** Owners and managers see Funds. */
  showFunds: boolean;
  /** The viewer's role, as the organization names it. */
  roleLabel: string;
  /** Counts beside Programs, Tasks and Whiteboards (chat counts itself, live). */
  counts: { projects: number; tasks: number; whiteboards: number };
  initialCollapsed: boolean;
  /** The viewer's own order of the sidebar's pages (D127), or null for the usual one. */
  sidebarOrder: string[] | null;
};

const COOKIE = "sidebar";

export function Sidebar(props: Props) {
  const [collapsed, setCollapsed] = useState(props.initialCollapsed);
  // the wide rail and the phone's slide-over share one order
  const [order, setOrder] = useState<string[] | null>(props.sidebarOrder);
  const reorder = (next: string[] | null) => {
    setOrder(next);
    void saveSidebarOrder({ order: next });
  };
  const [mobileOpen, setMobileOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();

  // close the slide-over after navigating
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setMobileOpen(false);
  }

  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `${COOKIE}=${next ? "collapsed" : "expanded"}; path=/; max-age=31536000; samesite=lax`;
  };

  const closeMobile = useCallback(() => {
    setMobileOpen(false);
    menuButtonRef.current?.focus();
  }, []);

  return (
    <>
      {/* Small screens: top bar with a menu button that opens a slide-over */}
      <div className="on-rail sticky top-0 z-30 flex items-center gap-3 bg-rail px-3 py-2 text-rail-ink min-[900px]:hidden print:hidden">
        <button
          ref={menuButtonRef}
          type="button"
          onClick={() => setMobileOpen(true)}
          className="inline-flex size-10 items-center justify-center rounded-md hover:bg-rail-hover"
          aria-label="Open navigation"
          aria-expanded={mobileOpen}
          aria-controls="mobile-nav"
        >
          <MenuIcon aria-hidden className="size-5" />
        </button>
        <HomeLink org={props.org} logo={props.logo} collapsed={false} />
        <div className="ml-auto flex items-center">{props.mobileActions}</div>
      </div>

      {mobileOpen ? (
        <SlideOver onClose={closeMobile}>
          <SidebarBody {...props} order={order} onReorder={reorder} collapsed={false} pathname={pathname} onClose={closeMobile} />
        </SlideOver>
      ) : null}

      {/* Wide screens: persistent rail, expanded (260px) or collapsed (64px) */}
      <aside
        className={`on-rail sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-rule bg-rail text-rail-ink transition-[width] duration-200 min-[900px]:flex print:hidden ${
          collapsed ? "w-[4.5rem]" : "w-[18rem]"
        }`}
        aria-label="Sidebar"
      >
        <SidebarBody {...props} order={order} onReorder={reorder} collapsed={collapsed} pathname={pathname} onToggle={toggle} />
      </aside>
    </>
  );
}

function HomeLink({ org, logo, collapsed }: { org: ShellOrg; logo: OrgLogo | null; collapsed: boolean }) {
  const href = `/${org.slug}/dashboard`;
  if (logo) {
    // the rail is dark in both modes (navy, or a deep accent, D110): the dark version if there is one, else the logo on a light backing
    return (
      <Link href={href} className="flex min-w-0 items-center rounded-md" aria-label={`${org.name} home`}>
        <span
          className={`inline-flex items-center justify-center overflow-hidden rounded-md ${logo.darkUrl ? "" : "bg-white p-1"} ${
            collapsed ? "size-10" : "h-10 max-w-[180px]"
          }`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- a signed storage link, not a static asset */}
          <img src={logo.darkUrl ?? logo.url} alt="" className="h-full w-auto max-w-full object-contain" />
        </span>
      </Link>
    );
  }
  return (
    <Link href={href} className="logo-link flex min-w-0 items-center gap-2" aria-label="Groundwork home">
      <Logo size={30} />
      {collapsed ? null : <Wordmark height={22} />}
    </Link>
  );
}

/** Stays at the foot of the sidebar when an organization's logo replaces Groundwork's (D86). */
function PoweredBy({ collapsed }: { collapsed: boolean }) {
  return (
    <p
      className={`flex items-center gap-1.5 px-3 pt-2 text-xs text-rail-ink-muted ${collapsed ? "justify-center px-0" : ""}`}
      title={collapsed ? "Powered by Groundwork" : undefined}
    >
      <Logo size={16} />
      {collapsed ? <span className="sr-only">Powered by Groundwork</span> : <span>Powered by Groundwork</span>}
    </p>
  );
}

function SidebarBody({
  org,
  logo,
  orgs,
  user,
  programs,
  showAttendance,
  showFunds,
  roleLabel,
  counts,
  collapsed,
  pathname,
  onToggle,
  onClose,
  order,
  onReorder,
}: Props & {
  collapsed: boolean;
  pathname: string;
  onToggle?: () => void;
  onClose?: () => void;
  order: string[] | null;
  onReorder: (next: string[] | null) => void;
}) {
  const t = useT();
  const chat = useChat();
  const base = `/${org.slug}`;
  const all = sections(t, { showAttendance, showFunds });
  const icon = (key: string) => all.find((s) => s.key === key)!.icon;
  const label = (key: string) => all.find((s) => s.key === key)!.label;
  const countFor: Record<string, number | undefined> = {
    projects: counts.projects,
    tasks: counts.tasks,
    whiteboards: counts.whiteboards,
    chat: chat.unread,
  };
  // the handoff's order (D119); Finances keeps its group (D110), and with two
  // or more programs, Programs opens to list them (D111)
  const usual: NavEntry[] = [
    ...["dashboard"].map((key) => item(key)),
    programs.length > 1
      ? {
          key: "projects",
          label: label("projects"),
          icon: icon("projects"),
          color: sectionColor("projects"),
          href: `${base}/projects`,
          count: counts.projects,
          items: [
            { href: `${base}/projects`, label: `All ${lower(t("project", "other"))}`, exact: true },
            ...programs.map((p) => ({ href: `${base}/projects/${p.id}`, label: p.name })),
          ],
        }
      : item("projects"),
    ...["tasks", "calendar", "documents", "whiteboards"].map((key) => item(key)),
    ...(showAttendance ? [item("attendance")] : []),
    ...["chat", "reports"].map((key) => item(key)),
    {
      key: "finances",
      label: "Finances",
      icon: Wallet,
      color: sectionColor("finances"),
      items: [
        ...(showFunds ? [{ href: `${base}/funds`, label: label("funds"), icon: icon("funds"), color: sectionColor("funds") }] : []),
        { href: `${base}/spending`, label: label("spending"), icon: icon("spending"), color: sectionColor("spending") },
      ],
    },
  ];
  const nav = inOrder(usual, order);
  const dndId = useId();
  const sensors = useSensors(
    // a few pixels of movement first, so a plain click still opens the page
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // on a phone, a long press, so the list still scrolls
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const labelOf = (id: string | number) => nav.find((e) => e.key === id)?.label ?? "page";
  const placeOf = (id: string | number) => nav.findIndex((e) => e.key === id) + 1;
  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${labelOf(active.id)}, place ${placeOf(active.id)} of ${nav.length}.`,
    onDragOver: ({ active, over }) => (over ? `${labelOf(active.id)} is at place ${placeOf(over.id)}.` : `${labelOf(active.id)} is outside the list.`),
    onDragEnd: ({ active, over }) => (over ? `Dropped ${labelOf(active.id)} at place ${placeOf(over.id)}.` : `Dropped ${labelOf(active.id)}.`),
    onDragCancel: ({ active }) => `${labelOf(active.id)} stays where it was.`,
  };
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const keys = nav.map((e) => e.key);
    onReorder(arrayMove(keys, keys.indexOf(String(active.id)), keys.indexOf(String(over.id))));
  };
  function item(key: string): NavItem {
    return { key, href: `${base}/${key}`, label: label(key), icon: icon(key), color: sectionColor(key), count: countFor[key] };
  }
  const isActive = (href: string, exact = false) => pathname === href || (!exact && pathname.startsWith(`${href}/`));

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className={`flex items-center gap-2 px-4 pt-5 pb-5 ${collapsed ? "flex-col px-2" : ""}`}>
        <Menu
          buttonLabel={`Organization: ${org.name}. Switch organization`}
          placement="bottom"
          className="min-w-0 flex-1"
          buttonClassName={`flex w-full min-w-0 items-center gap-3 rounded-lg p-1 text-left hover:bg-rail-hover ${collapsed ? "justify-center" : ""}`}
          button={
            <>
              <OrgMark org={org} logo={logo} />
              {collapsed ? null : (
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-heading text-[1.05rem] font-bold">{org.name}</span>
                  <span className="block truncate text-sm text-rail-ink-muted">{roleLabel}</span>
                </span>
              )}
            </>
          }
        >
          {(close) => (
            <>
              <p className="px-3 pt-1.5 pb-1 font-heading text-xs font-bold tracking-wider text-ink-muted uppercase">
                Organizations
              </p>
              {orgs.map((o) => (
                <Link
                  key={o.slug}
                  role="menuitem"
                  href={`/${o.slug}/dashboard`}
                  className={menuItemClass}
                  aria-current={o.slug === org.slug ? "true" : undefined}
                  onClick={close}
                >
                  <span className="min-w-0 flex-1 truncate">{o.name}</span>
                  {o.slug === org.slug ? (
                    <>
                      <Check aria-hidden className="size-4" />
                      <span className="sr-only">(current)</span>
                    </>
                  ) : null}
                </Link>
              ))}
              <div className="my-1 border-t border-rule" />
              <Link role="menuitem" href="/create-organization" className={menuItemClass} onClick={close}>
                <Plus aria-hidden className="size-4" />
                Create organization
              </Link>
            </>
          )}
        </Menu>
        {onToggle ? (
          <button
            type="button"
            onClick={onToggle}
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-md text-rail-ink-muted hover:bg-rail-hover hover:text-rail-ink"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <PanelLeftOpen aria-hidden className="size-5" /> : <PanelLeftClose aria-hidden className="size-5" />}
          </button>
        ) : null}
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            className="inline-flex size-9 items-center justify-center rounded-md hover:bg-rail-hover"
            aria-label="Close navigation"
          >
            <X aria-hidden className="size-5" />
          </button>
        ) : null}
      </div>

      <nav aria-label="Main" className="min-h-0 flex-1 overflow-y-auto px-3 pb-2">
        <DndContext
          id={dndId}
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={onDragEnd}
          accessibility={{
            announcements,
            screenReaderInstructions: {
              draggable: "To move this page in the sidebar, press Space or Enter, use the up and down arrows, then Space or Enter to drop it. Escape cancels.",
            },
          }}
        >
          <SortableContext items={nav.map((e) => e.key)} strategy={verticalListSortingStrategy}>
            <ul className="flex flex-col gap-1">
              {nav.map((entry) => (
                <SortableRow key={entry.key} id={entry.key} label={entry.label} disabled={collapsed}>
                  {"items" in entry ? (
                    // the narrow rail has no room for a heading: it shows the group's own page, or its pages as icons
                    collapsed ? (
                      entry.href ? (
                        <NavLink href={entry.href} label={entry.label} icon={entry.icon} color={entry.color} active={isActive(entry.href)} collapsed count={entry.count} />
                      ) : (
                        <ul className="flex flex-col gap-1">
                          {entry.items.map((sub) => (
                            <li key={sub.href}>
                              <NavLink href={sub.href} label={sub.label} icon={sub.icon} color={sub.color} active={isActive(sub.href, sub.exact)} collapsed />
                            </li>
                          ))}
                        </ul>
                      )
                    ) : (
                      <NavGroup group={entry} isActive={isActive} />
                    )
                  ) : (
                    <NavLink href={entry.href} label={entry.label} icon={entry.icon} color={entry.color} active={isActive(entry.href)} collapsed={collapsed} count={entry.count} />
                  )}
                </SortableRow>
              ))}
            </ul>
          </SortableContext>
        </DndContext>
        {order && !collapsed ? (
          <button
            type="button"
            onClick={() => onReorder(null)}
            className="mt-2 inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm text-rail-ink-muted hover:bg-rail-hover hover:text-rail-ink"
          >
            <RotateCcw aria-hidden className="size-4" />
            Reset order
          </button>
        ) : null}
      </nav>

      <div className="mx-3 mt-2 flex flex-col gap-1 border-t border-rule pt-3 pb-4">
        <NavLink
          href={`${base}/settings`}
          label={label("settings")}
          icon={icon("settings")}
          color={sectionColor("settings")}
          active={isActive(`${base}/settings`)}
          collapsed={collapsed}
        />
        <form action="/auth/signout" method="post">
          <button
            type="submit"
            aria-label={collapsed ? "Sign out" : undefined}
            title={collapsed ? `Sign out (${user.email})` : user.email}
            className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left font-heading text-[1.05rem] font-medium text-rail-ink transition-colors hover:bg-rail-hover ${
              collapsed ? "justify-center px-0" : ""
            }`}
          >
            <LogOut aria-hidden className="size-5 shrink-0 text-rail-ink-muted" />
            {collapsed ? null : <span className="min-w-0 flex-1 truncate">Sign out</span>}
          </button>
        </form>
        {logo ? <PoweredBy collapsed={collapsed} /> : null}
      </div>
    </div>
  );
}

/** The organization's mark: its uploaded logo, or its first letter on ink. */
function OrgMark({ org, logo }: { org: ShellOrg; logo: OrgLogo | null }) {
  if (logo) {
    return (
      <span className="inline-flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-rule bg-white p-1">
        {/* eslint-disable-next-line @next/next/no-img-element -- a signed storage link, not a static asset */}
        <img src={logo.url} alt="" className="h-full w-auto max-w-full object-contain" />
      </span>
    );
  }
  return (
    <span aria-hidden className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-ink font-heading text-lg font-bold text-canvas">
      {org.name.slice(0, 1).toUpperCase()}
    </span>
  );
}

/**
 * The usual order with the viewer's own laid over it (D127): pages they've
 * placed come first in their order; any page their order doesn't name (one
 * added since, or one they've only just gained) keeps its usual place.
 */
function inOrder(usual: NavEntry[], order: string[] | null): NavEntry[] {
  if (!order) return usual;
  const byKey = new Map(usual.map((e) => [e.key, e]));
  const placed = order.map((key) => byKey.get(key)).filter((e): e is NavEntry => Boolean(e));
  const result = [...placed];
  usual.forEach((entry, i) => {
    if (!order.includes(entry.key)) result.splice(Math.min(i, result.length), 0, entry);
  });
  return result;
}

/**
 * One sidebar row that can be dragged to a new place (D127). A mouse drags
 * the whole row; a keyboard uses the grip that appears on hover or focus.
 * A click that ends a drag doesn't also open the page.
 */
function SortableRow({ id, label, disabled, children }: { id: string; label: string; disabled: boolean; children: ReactNode }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id, disabled });
  const dragged = useRef(false);
  useEffect(() => {
    if (isDragging) {
      dragged.current = true;
      return;
    }
    if (!dragged.current) return;
    // the click that ends a drag lands just after this
    const timer = window.setTimeout(() => (dragged.current = false), 0);
    return () => window.clearTimeout(timer);
  }, [isDragging]);
  // dnd-kit types its listeners loosely; these are the React handlers it built
  const on = (listeners ?? {}) as {
    onMouseDown?: React.MouseEventHandler<HTMLLIElement>;
    onTouchStart?: React.TouchEventHandler<HTMLLIElement>;
    onKeyDown?: React.KeyboardEventHandler<HTMLButtonElement>;
  };
  return (
    <li
      ref={setNodeRef}
      data-nav-key={id}
      style={{ transform: transform ? `translate3d(0, ${Math.round(transform.y)}px, 0)` : undefined, transition, zIndex: isDragging ? 10 : undefined }}
      className={`group/row relative ${isDragging ? "rounded-xl border border-dashed border-rail-ink-muted bg-rail" : ""}`}
      onMouseDown={on.onMouseDown}
      onTouchStart={on.onTouchStart}
      onClickCapture={(e) => {
        if (dragged.current) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
      onDragStart={(e) => e.preventDefault()}
    >
      {children}
      {disabled ? null : (
        <button
          ref={setActivatorNodeRef}
          type="button"
          {...attributes}
          onKeyDown={on.onKeyDown}
          aria-label={`Move ${label}`}
          className="absolute top-2.5 -left-3 inline-flex h-6 w-3 cursor-grab items-center justify-center rounded text-rail-ink-muted opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100 active:cursor-grabbing"
        >
          <GripVertical aria-hidden className="size-3.5" />
        </button>
      )}
    </li>
  );
}

type NavItem = { key: string; href: string; label: string; icon: IconType; color: string; count?: number };
/** A page under a heading: an icon is optional, and `exact` keeps an overview page from matching the pages under it. */
type SubItem = { href: string; label: string; icon?: IconType; color?: string; exact?: boolean };
type NavGroupEntry = { key: string; label: string; icon: IconType; color: string; href?: string; count?: number; items: SubItem[] };
type NavEntry = NavItem | NavGroupEntry;

/**
 * A heading that opens and closes its pages: Finances (D110), and Programs
 * once there are two or more (D111). It opens by itself on one of its pages.
 */
function NavGroup({
  group,
  isActive,
}: {
  group: NavGroupEntry;
  isActive: (href: string, exact?: boolean) => boolean;
}) {
  const listId = useId();
  const current = group.items.some((sub) => isActive(sub.href, sub.exact));
  const [open, setOpen] = useState(current);
  // arriving on one of its pages opens it
  const [wasCurrent, setWasCurrent] = useState(current);
  if (current !== wasCurrent) {
    setWasCurrent(current);
    if (current) setOpen(true);
  }
  const Icon = group.icon;
  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen(!open)}
        className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left font-heading text-[1.05rem] transition-colors hover:bg-rail-hover ${
          current && !open ? "bg-rail-active font-bold" : "font-medium"
        }`}
      >
        <Icon
          aria-hidden
          weight={current && !open ? "fill" : "regular"}
          className={`size-5 shrink-0 ${group.color}`}
        />
        <span className="min-w-0 flex-1 truncate">{group.label}</span>
        {group.count ? <CountPill count={group.count} /> : null}
        <ChevronDown aria-hidden className={`size-4 shrink-0 text-rail-ink-muted transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      <ul id={listId} hidden={!open} className="mt-1 flex flex-col gap-1 pl-5">
        {group.items.map((sub) => (
          <li key={sub.href}>
            <NavLink href={sub.href} label={sub.label} icon={sub.icon} color={sub.color} active={isActive(sub.href, sub.exact)} collapsed={false} />
          </li>
        ))}
      </ul>
    </>
  );
}

function CountPill({ count }: { count: number }) {
  return <span className="shrink-0 font-heading text-sm font-semibold tabular-nums text-rail-ink">{count > 99 ? "99+" : count}</span>;
}

/**
 * One sidebar link (D119). Each page's icon keeps its own colour; the
 * current page adds the brand tint, a filled icon and a bold label. A count sits on the right and is part of the link's name.
 */
function NavLink({
  href,
  label,
  icon: Icon,
  color,
  active,
  collapsed,
  count,
}: {
  href: string;
  label: string;
  icon?: IconType;
  color?: string;
  active: boolean;
  collapsed: boolean;
  count?: number;
}) {
  const name = count ? `${label}, ${count}` : label;
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      aria-label={collapsed || count ? name : undefined}
      title={collapsed ? name : undefined}
      className={`relative flex min-h-11 items-center gap-3 rounded-xl px-3 font-heading text-[1.05rem] transition-colors ${
        collapsed ? "justify-center px-0" : ""
      } ${active ? "bg-rail-active font-bold text-rail-active-ink" : "font-medium text-rail-ink hover:bg-rail-hover"}`}
    >
      {Icon ? (
        <Icon aria-hidden weight={active ? "fill" : "regular"} className={`size-5 shrink-0 ${color ?? (active ? "text-accent" : "text-rail-ink-muted")}`} />
      ) : (
        <span aria-hidden className="inline-flex size-5 shrink-0 items-center justify-center">
          <span className={`size-1.5 rounded-full ${active ? "bg-accent" : "bg-current"}`} />
        </span>
      )}
      {collapsed ? (
        count ? (
          <span aria-hidden className="absolute top-1 right-1 size-2 rounded-full bg-accent" />
        ) : null
      ) : (
        <>
          <span className="min-w-0 flex-1 truncate">{label}</span>
          {count ? <CountPill count={count} /> : null}
        </>
      )}
    </Link>
  );
}

/** Modal slide-over with a focus trap; Escape or the backdrop closes it. */
function SlideOver({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const focusables = () =>
      Array.from(
        panel.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])'),
      );
    focusables()[0]?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key !== "Tab") return;
      const list = focusables();
      if (list.length === 0) return;
      const first = list[0]!;
      const last = list[list.length - 1]!;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 min-[900px]:hidden">
      <div className="absolute inset-0 bg-scrim/55" aria-hidden onClick={onClose} />
      <div
        ref={panelRef}
        id="mobile-nav"
        role="dialog"
        aria-modal="true"
        aria-label="Navigation"
        className="on-rail slide-over-panel absolute inset-y-0 left-0 flex w-[280px] max-w-[85vw] flex-col bg-rail text-rail-ink"
      >
        {children}
      </div>
    </div>
  );
}
