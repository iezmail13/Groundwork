"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Check } from "@/components/ui/icons";
import { Menu, menuItemClass } from "@/components/ui/menu";

/** The "Filter" text button on Programs: pick a lead to show only their programs. */
export function ProgramLeadFilter({
  label,
  options,
  current,
  clearHref,
  icon,
}: {
  label: string;
  options: { id: string; name: string; href: string }[];
  current: string | null;
  clearHref: string;
  icon: ReactNode;
}) {
  if (options.length === 0) return null;
  const chosen = options.find((o) => o.id === current);
  return (
    <Menu
      placement="bottom"
      align="right"
      buttonLabel={chosen ? `${label}: ${chosen.name}` : label}
      buttonClassName="inline-flex h-11 items-center gap-2 rounded-xl border border-transparent px-3 font-heading text-[1.05rem] font-bold text-accent hover:border-rule"
      button={
        <>
          {icon}
          {chosen ? chosen.name : "Filter"}
        </>
      }
    >
      {(close) => (
        <>
          <Link role="menuitemradio" aria-checked={!chosen} href={clearHref} className={menuItemClass} onClick={close}>
            <span className="flex-1">Anyone</span>
            {!chosen ? <Check aria-hidden className="size-4 text-accent" /> : null}
          </Link>
          {options.map((o) => (
            <Link key={o.id} role="menuitemradio" aria-checked={o.id === current} href={o.href} className={menuItemClass} onClick={close}>
              <span className="flex-1">{o.name}</span>
              {o.id === current ? <Check aria-hidden className="size-4 text-accent" /> : null}
            </Link>
          ))}
        </>
      )}
    </Menu>
  );
}
