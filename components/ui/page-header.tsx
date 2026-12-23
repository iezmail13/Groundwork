import Link from "next/link";
import type { ReactNode } from "react";

export type Tab = { label: string; href: string; active: boolean; count?: number };

/**
 * The top of a page (D119): a small muted summary line, a large condensed
 * title, and its actions on the right (at most one filled primary). Views
 * sit underneath as underlined tabs, each with its count.
 */
export function PageHeader({
  title,
  summary,
  description,
  actions,
  tabs,
  tabsLabel,
}: {
  title: ReactNode;
  /** A short line above the title, like "6 active · 1 planning". */
  summary?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  /** Only pass tabs when the section has more than one view. */
  tabs?: Tab[];
  tabsLabel?: string;
}) {
  const hasTabs = Boolean(tabs && tabs.length > 1);
  return (
    <header className={hasTabs ? "border-b border-rule" : ""}>
      <div className="flex flex-wrap items-end justify-between gap-4 pb-5">
        <div className="min-w-0">
          {summary ? <p className="mb-1 font-heading text-[1.05rem] font-medium text-ink-muted">{summary}</p> : null}
          <h1 className="font-heading text-[2rem] leading-tight font-bold tracking-tight sm:text-[2.4rem]">{title}</h1>
          {description ? <p className="mt-1 max-w-2xl text-ink-muted">{description}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-3">{actions}</div> : null}
      </div>
      {hasTabs ? (
        <nav aria-label={tabsLabel ?? "Views"} className="-mb-px flex gap-2 overflow-x-auto">
          {tabs!.map((tab) => (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={tab.active ? "page" : undefined}
              className={`border-b-[3px] px-4 py-3 font-heading text-[1.05rem] whitespace-nowrap transition-colors ${
                tab.active ? "border-accent font-bold text-ink" : "border-transparent font-semibold text-ink-muted hover:border-rule hover:text-ink"
              }`}
            >
              {tab.label}
              {tab.count !== undefined ? <span className="ml-1.5 tabular-nums">{tab.count}</span> : null}
            </Link>
          ))}
        </nav>
      ) : null}
    </header>
  );
}

/**
 * Pill filters under the tabs (D119): the chosen one is filled ink, the rest
 * outlined. They are links, so the filter lives in the address.
 */
export function FilterPills({ label, pills }: { label: string; pills: { label: string; href: string; active: boolean; icon?: ReactNode }[] }) {
  return (
    <nav aria-label={label} className="flex flex-wrap gap-2.5">
      {pills.map((pill) => (
        <Link
          key={pill.href}
          href={pill.href}
          aria-current={pill.active ? "true" : undefined}
          className={`inline-flex h-11 items-center gap-2 rounded-full border px-5 font-heading font-bold transition-[transform,border-color] hover:-translate-y-px ${
            pill.active ? "border-ink bg-ink text-canvas" : "border-rule text-ink-muted hover:border-ink-muted hover:text-ink"
          }`}
        >
          {pill.icon}
          {pill.label}
        </Link>
      ))}
    </nav>
  );
}
