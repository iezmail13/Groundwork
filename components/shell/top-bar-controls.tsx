"use client";

import Link from "next/link";
import {
  CalendarPlus,
  ChalkboardSimpleIcon,
  ChevronDown,
  FolderPlus,
  ListChecks,
  LogOut,
  Plus,
  Upload,
  UserRound,
} from "@/components/ui/icons";
import { Menu, menuItemClass } from "@/components/ui/menu";
import { useT } from "@/lib/terminology/context";
import { lower } from "@/lib/terminology/t";

/**
 * "Quick add" in the top bar (D119): starts something new from any page. Each
 * item opens the page that makes it with its form already open (?new=1).
 * Only what the viewer is allowed to create is offered.
 */
export function QuickAdd({ base, canCreateProject, canWrite }: { base: string; canCreateProject: boolean; canWrite: boolean }) {
  const t = useT();
  if (!canWrite) return null;
  const items = [
    { href: `${base}/tasks/new`, label: `New ${lower(t("task"))}`, icon: ListChecks },
    { href: `${base}/calendar?new=1`, label: `New ${lower(t("event"))}`, icon: CalendarPlus },
    { href: `${base}/documents?new=1`, label: `Upload a ${lower(t("document"))}`, icon: Upload },
    { href: `${base}/whiteboards?new=1`, label: `New ${lower(t("whiteboard"))}`, icon: ChalkboardSimpleIcon },
    ...(canCreateProject ? [{ href: `${base}/projects?new=1`, label: `New ${lower(t("project"))}`, icon: FolderPlus }] : []),
  ];
  return (
    <Menu
      placement="bottom"
      align="right"
      buttonLabel="Quick add"
      buttonClassName="inline-flex h-11 items-center gap-2 rounded-xl border border-accent px-4 font-heading font-bold text-accent transition-transform hover:-translate-y-px"
      button={
        <>
          <Plus aria-hidden weight="bold" className="size-5" />
          <span className="hidden lg:inline">Quick add</span>
          <ChevronDown aria-hidden className="size-4" />
        </>
      }
    >
      {(close) =>
        items.map((item) => (
          <Link key={item.href} role="menuitem" href={item.href} className={menuItemClass} onClick={close}>
            <item.icon aria-hidden className="size-4" />
            {item.label}
          </Link>
        ))
      }
    </Menu>
  );
}

/** The avatar at the end of the top bar: who you are, your profile and signing out. */
export function AccountMenu({
  user,
  base,
  roleLabel,
}: {
  user: { userId: string; name: string; email: string; initials: string };
  base: string;
  roleLabel: string;
}) {
  return (
    <Menu
      placement="bottom"
      align="right"
      buttonLabel={`Account: ${user.name}`}
      buttonClassName="inline-flex size-11 items-center justify-center rounded-full border border-rule bg-accent-tint font-heading font-bold text-accent"
      button={<span aria-hidden>{user.initials}</span>}
    >
      {() => (
        <>
          <div className="px-3 py-2">
            <p className="truncate text-sm font-semibold">{user.name}</p>
            <p className="truncate text-sm text-ink-muted">{user.email}</p>
            <p className="text-sm text-ink-muted">{roleLabel}</p>
          </div>
          <div className="my-1 border-t border-rule" />
          <Link role="menuitem" href={`${base}/members/${user.userId}`} className={menuItemClass}>
            <UserRound aria-hidden className="size-4" />
            Your profile
          </Link>
          <form action="/auth/signout" method="post">
            <button type="submit" role="menuitem" className={menuItemClass}>
              <LogOut aria-hidden className="size-4" />
              Sign out
            </button>
          </form>
        </>
      )}
    </Menu>
  );
}
