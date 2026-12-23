import Link from "next/link";
import type { ComponentProps } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "rail" | "text";
type Size = "sm" | "md";

const base =
  "inline-flex items-center justify-center gap-2 rounded-xl font-heading font-bold whitespace-nowrap transition-[transform,border-color,background-color] duration-150 disabled:cursor-not-allowed disabled:opacity-60 active:translate-y-px";

const variants: Record<Variant, string> = {
  primary: "bg-accent text-on-accent border border-accent hover:-translate-y-px",
  secondary: "bg-canvas text-ink border border-rule hover:border-ink",
  ghost: "text-ink border border-transparent hover:border-rule hover:bg-alt",
  // a text button in the accent, like "Filter" in a page header (D119)
  text: "text-accent border border-transparent hover:border-rule",
  // destructive: outlined in the "bad" colour, with bold text and an icon
  danger: "bg-canvas text-bad-ink border-2 border-bad hover:bg-bad-tint",
  rail: "text-rail-ink border border-transparent hover:bg-rail-hover",
};

const sizes: Record<Size, string> = {
  sm: "h-9 px-3 text-sm",
  md: "h-11 px-5 text-base",
};

export function buttonClass(variant: Variant = "primary", size: Size = "md", extra = "") {
  return `${base} ${variants[variant]} ${sizes[size]} ${extra}`;
}

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  type = "button",
  ...props
}: ComponentProps<"button"> & { variant?: Variant; size?: Size }) {
  return <button type={type} className={buttonClass(variant, size, className)} {...props} />;
}

export function ButtonLink({
  variant = "primary",
  size = "md",
  className = "",
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant; size?: Size }) {
  return <Link className={buttonClass(variant, size, className)} {...props} />;
}
