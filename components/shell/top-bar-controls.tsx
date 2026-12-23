"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  CalendarPlus,
  ChalkboardSimpleIcon,
  ChevronDown,
  FolderPlus,
  ListChecks,
  LogOut,
  MessageSquareText,
  Plus,
  QuestionIcon,
  Upload,
  UserRound,
  X,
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
    { href: `${base}/discussions?new=1`, label: "New discussion", icon: MessageSquareText },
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

/** The help button: keyboard shortcuts and where things live. */
export function HelpButton({ base }: { base: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (open) dialogRef.current?.showModal();
  }, [open]);
  const close = () => {
    dialogRef.current?.close();
    setOpen(false);
    buttonRef.current?.focus();
  };
  const shortcuts: [string, string][] = [
    ["Ctrl K", `Search ${lower(t("project", "other"))}, ${lower(t("task", "other"))}, files and people`],
    ["← →", "Move between open pages in the tab strip"],
    ["Enter", "Open the page under focus"],
    ["Delete", "Close the page under focus (the dashboard stays)"],
    ["Esc", "Close a menu, dialog or search"],
  ];
  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label="Help and keyboard shortcuts"
        className="inline-flex size-11 items-center justify-center rounded-xl border border-rule text-ink transition-colors hover:border-ink-muted"
      >
        <QuestionIcon aria-hidden className="size-5" />
      </button>
      {open ? (
        <dialog
          ref={dialogRef}
          aria-labelledby="help-title"
          onCancel={(e) => {
            e.preventDefault();
            close();
          }}
          className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-xl border border-rule bg-canvas p-0 text-ink backdrop:bg-scrim/50"
        >
          <div className="flex items-center justify-between border-b border-rule px-5 py-4">
            <h2 id="help-title" className="font-heading text-xl font-bold">
              Help
            </h2>
            <button type="button" onClick={close} aria-label="Close help" className="inline-flex size-9 items-center justify-center rounded-md hover:bg-alt">
              <X aria-hidden className="size-4" />
            </button>
          </div>
          <div className="flex flex-col gap-5 px-5 py-4">
            <section>
              <h3 className="font-heading font-bold">Keyboard shortcuts</h3>
              <table className="mt-2 w-full text-left text-sm">
                <tbody>
                  {shortcuts.map(([keys, what]) => (
                    <tr key={keys} className="border-b border-rule last:border-0">
                      <th scope="row" className="py-2 pr-4 font-normal whitespace-nowrap">
                        <kbd className="rounded-md border border-rule bg-alt px-1.5 py-0.5 font-sans text-xs">{keys}</kbd>
                      </th>
                      <td className="py-2">{what}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
            <section>
              <h3 className="font-heading font-bold">Where things live</h3>
              <ul className="mt-2 flex flex-col gap-1 text-sm">
                <li>
                  <Link className="text-accent underline-offset-2 hover:underline" href={`${base}/settings`} onClick={close}>
                    {t("section.settings")}
                  </Link>{" "}
                  holds your profile, theme, notifications and calendar feed.
                </li>
                <li>
                  <Link className="text-accent underline-offset-2 hover:underline" href={`${base}/notifications`} onClick={close}>
                    Notifications
                  </Link>{" "}
                  keeps everything the bell has shown you.
                </li>
                <li>
                  <Link className="text-accent underline-offset-2 hover:underline" href={`${base}/activity`} onClick={close}>
                    Activity
                  </Link>{" "}
                  lists recent changes across your organization.
                </li>
              </ul>
            </section>
          </div>
        </dialog>
      ) : null}
    </>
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
