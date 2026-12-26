import type { ReactNode } from "react";
import { FilterPills } from "@/components/ui/filter-pills";

export { FilterPills };

export type Tab = { label: string; href: string; active: boolean; count?: number };

/**
 * The top of a page (D119, D120): a small muted summary line, a large
 * condensed title, and its actions on the right (at most one filled primary).
 * Views sit underneath as pills with their counts (no tabs, D120), and a
 * page can put its own filters on the same row.
 */
export function PageHeader({
  title,
  summary,
  description,
  actions,
  tabs,
  tabsLabel,
  filters,
}: {
  title: ReactNode;
  /** A short line above the title, like "6 active · 1 planning". */
  summary?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  /** The section's views. Only pass them when there is more than one. */
  tabs?: Tab[];
  tabsLabel?: string;
  /** More filters, shown after the views on the same row. */
  filters?: ReactNode;
}) {
  const hasViews = Boolean(tabs && tabs.length > 1);
  return (
    <header className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          {summary ? <p className="mb-1 font-heading text-[1.05rem] font-medium text-ink-muted">{summary}</p> : null}
          <h1 className="font-heading text-[2rem] leading-tight font-bold tracking-tight sm:text-[2.4rem]">{title}</h1>
          {description ? <p className="mt-1 max-w-2xl text-ink-muted">{description}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-3">{actions}</div> : null}
      </div>
      {hasViews || filters ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          {hasViews ? (
            <FilterPills
              label={tabsLabel ?? "Views"}
              pills={tabs!.map((tab) => ({
                label: tab.count !== undefined ? `${tab.label} ${tab.count}` : tab.label,
                href: tab.href,
                active: tab.active,
              }))}
            />
          ) : null}
          {hasViews && filters ? <span aria-hidden className="hidden h-8 w-px bg-rule sm:block" /> : null}
          {filters}
        </div>
      ) : null}
    </header>
  );
}
