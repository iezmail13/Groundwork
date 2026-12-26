// A program's status (D119): one of four, worked out from its dates and its
// work, never stored. Shown as a badge with its own icon and word.
//
//   planning  — it hasn't started yet (its start date is after today)
//   overdue   — its end date has passed with work still open
//   at_risk   — work is overdue, or progress trails the time gone by more
//               than a quarter of the program
//   on_track  — anything else
//
// Beside the badge, healthReason() says why in a few words, and the progress
// bar shows work done against time used (D128).
//
// Archived programs are closed and carry no status.

export type Health = "on_track" | "at_risk" | "overdue" | "planning";

export type HealthInput = {
  today: string; // YYYY-MM-DD
  start: string | null;
  end: string | null;
  done: number;
  total: number;
  overdueTasks: number;
};

const DAY = 86_400_000;

/** How far behind schedule progress may fall before a program is at risk. */
export const RISK_GAP = 0.25;

export function programHealth({ today, start, end, done, total, overdueTasks }: HealthInput): Health {
  if (start && start > today) return "planning";
  const open = total - done;
  if (end && end < today && open > 0) return "overdue";
  if (overdueTasks > 0) return "at_risk";
  if (start && end && end > start && total > 0) {
    const elapsed = Math.min(1, (Date.parse(today) - Date.parse(start)) / (Date.parse(end) - Date.parse(start)));
    if (elapsed - done / total > RISK_GAP) return "at_risk";
  }
  return "on_track";
}

/**
 * How much of a program's time has gone by, 0 to 1 (D128), or null when it
 * has no start and end to measure against.
 */
export function timeUsed({ today, start, end }: { today: string; start: string | null; end: string | null }): number | null {
  if (!start || !end || end <= start) return null;
  const share = (Date.parse(today) - Date.parse(start)) / (Date.parse(end) - Date.parse(start));
  return Math.max(0, Math.min(1, share));
}

/**
 * Why a program has its status, in a few plain words beside the badge (D128):
 * "Starts 3 Mar", "2 overdue", "Behind: 20% done, 60% of time used",
 * "Ended 5 Jan, 4 still open", "Keeping pace", "All done", "No work yet".
 * `date` formats a date the way the page does.
 */
export function healthReason(input: HealthInput, health: Health, date: (d: string) => string): string {
  const { today, start, end, done, total, overdueTasks } = input;
  const open = total - done;
  switch (health) {
    case "planning":
      return start ? `Starts ${date(start)}` : "Not started";
    case "overdue":
      return end ? `Ended ${date(end)}, ${open} still open` : `${open} still open`;
    case "at_risk": {
      if (overdueTasks > 0) return `${overdueTasks} overdue`;
      const used = timeUsed({ today, start, end }) ?? 0;
      return `Behind: ${percent(done, total)}% done, ${Math.round(used * 100)}% of time used`;
    }
    case "on_track":
      if (total === 0) return "No work yet";
      if (open === 0) return "All done";
      return "Keeping pace";
  }
}

function percent(part: number, whole: number): number {
  return whole === 0 ? 0 : Math.round((part / whole) * 100);
}

/** Whole days between two dates, for summaries. */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b) - Date.parse(a)) / DAY);
}
