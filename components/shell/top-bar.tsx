import type { ReactNode } from "react";

/**
 * The top of the work area on wide screens (D119): the strip of open pages,
 * then a bar with search on the left and the viewer's controls on the right
 * (Quick add, help, notifications, the avatar). Anything passed as `notice`
 * sits full-width beneath, like the scheduled-maintenance banner. Small
 * screens show the controls in the sidebar's top bar instead.
 */
export function TopBar({ tabs, search, actions, notice }: { tabs: ReactNode; search: ReactNode; actions: ReactNode; notice?: ReactNode }) {
  return (
    <div className="sticky top-0 z-20 bg-canvas print:hidden">
      {tabs}
      <div className="hidden h-[4.5rem] items-center gap-4 border-b border-rule px-4 sm:px-8 min-[900px]:flex">
        <div className="min-w-0 flex-1">{search}</div>
        <div role="toolbar" aria-label="Your controls" className="flex shrink-0 items-center gap-2.5">
          {actions}
        </div>
      </div>
      {notice}
    </div>
  );
}
