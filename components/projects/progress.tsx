/**
 * Progress (D119): one brand-coloured, outlined bar with the percentage as
 * text. The bar never changes colour; status is a separate badge.
 */
export function ProgressBar({ done, total, label }: { done: number; total: number; label?: string }) {
  const pct = total === 0 ? 0 : Math.round((done / total) * 100);
  return (
    <div className="flex min-w-36 items-center gap-3">
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-valuetext={`${pct}%, ${done} of ${total} done`}
        aria-label={label}
        className="h-3 flex-1 overflow-hidden rounded-full border border-accent bg-accent-tint"
      >
        <div className="progress-fill h-full rounded-full bg-accent" style={{ width: `${Math.max(pct, total ? 3 : 0)}%` }} />
      </div>
      <span className="w-11 text-right font-heading font-bold tabular-nums">{pct}%</span>
    </div>
  );
}

/**
 * Work against time (D128): the bar fills with the share of work done, and a
 * dark tick marks how much of the program's time has gone by. When the fill
 * is behind the tick, work is behind the calendar. The words under it say
 * the same thing: "3 of 12 done · 40% of time used".
 */
export function WorkVsTime({
  done,
  total,
  timeUsed,
  label,
  taskWord,
}: {
  done: number;
  total: number;
  /** 0 to 1, or null when the program has no start and end dates. */
  timeUsed: number | null;
  label: string;
  /** The organization's word for a piece of work, plural, in lower case. */
  taskWord: string;
}) {
  const pct = total === 0 ? 0 : Math.round((done / total) * 100);
  const time = timeUsed === null ? null : Math.round(timeUsed * 100);
  const words = total === 0 ? `No ${taskWord} yet` : `${done} of ${total} done`;
  const timeWords = time === null ? "no dates set" : `${time}% of time used`;
  return (
    <div className="flex min-w-48 flex-col gap-1.5">
      <div className="flex items-center gap-3">
        <div
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          aria-valuetext={`${pct}% done: ${words}, ${timeWords}`}
          aria-label={label}
          className="relative h-3 flex-1 rounded-full border border-accent bg-accent-tint"
        >
          <div className="progress-fill h-full rounded-full bg-accent" style={{ width: `${Math.max(pct, total ? 3 : 0)}%` }} />
          {time === null ? null : (
            <span
              aria-hidden
              data-time-used={time}
              className="absolute -top-1 -bottom-1 w-0.5 -translate-x-1/2 rounded-full bg-ink"
              style={{ left: `${time}%` }}
            />
          )}
        </div>
        <span className="w-11 text-right font-heading font-bold tabular-nums">{pct}%</span>
      </div>
      <p className="text-sm text-ink-muted">
        {words}
        {total === 0 && time === null ? null : <> · {timeWords}</>}
      </p>
    </div>
  );
}
