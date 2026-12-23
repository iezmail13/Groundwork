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
