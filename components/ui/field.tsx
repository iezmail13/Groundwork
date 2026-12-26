import { CircleAlert } from "@/components/ui/icons";
import type { ComponentProps, ReactNode } from "react";

// A ruled control. Focus draws a 2px ring set off from the border; disabled
// controls dim and refuse the pointer, and their label dims with them.
export const inputClass =
  "w-full rounded-md border border-rule bg-canvas px-3 py-2 text-ink placeholder:text-ink-muted hover:border-ink-muted focus-visible:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:border-rule aria-[invalid=true]:border-bad aria-[invalid=true]:border-2";

export const labelClass = "font-heading text-sm font-semibold leading-none has-[+:disabled]:cursor-not-allowed has-[+:disabled]:opacity-60";

/** A label on its own, for a control laid out outside `Field`. */
export function Label({ className = "", ...props }: ComponentProps<"label">) {
  return <label className={`${labelClass} ${className}`} {...props} />;
}

export function Field({
  label,
  htmlFor,
  error,
  hint,
  children,
  className = "",
}: {
  label: ReactNode;
  htmlFor: string;
  error?: string[] | string;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const message = Array.isArray(error) ? error[0] : error;
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && !message ? (
        <p id={`${htmlFor}-hint`} className="text-sm text-ink-muted">
          {hint}
        </p>
      ) : null}
      {message ? (
        <p id={`${htmlFor}-error`} className="flex items-start gap-1.5 text-sm font-semibold text-bad-ink" role="alert">
          <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          {message}
        </p>
      ) : null}
    </div>
  );
}

export function Input({ className = "", invalid, ...props }: ComponentProps<"input"> & { invalid?: boolean }) {
  return (
    <input
      className={`${inputClass} ${className}`}
      aria-invalid={invalid || undefined}
      aria-describedby={invalid ? `${props.id}-error` : undefined}
      {...props}
    />
  );
}

export function Textarea({ className = "", invalid, ...props }: ComponentProps<"textarea"> & { invalid?: boolean }) {
  return (
    <textarea
      className={`${inputClass} min-h-20 resize-y ${className}`}
      aria-invalid={invalid || undefined}
      aria-describedby={invalid ? `${props.id}-error` : undefined}
      {...props}
    />
  );
}

export function Select({ className = "", invalid, ...props }: ComponentProps<"select"> & { invalid?: boolean }) {
  return (
    <select
      className={`${inputClass} appearance-auto ${className}`}
      aria-invalid={invalid || undefined}
      aria-describedby={invalid ? `${props.id}-error` : undefined}
      {...props}
    />
  );
}
