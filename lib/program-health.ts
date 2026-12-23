// A program's status (D119): one of four, worked out from its dates and its
// work, never stored. Shown as a badge with its own icon and word.
//
//   planning  — it hasn't started yet (its start date is after today)
//   overdue   — its end date has passed with work still open
//   at_risk   — work is overdue, or progress trails the time gone by more
//               than a quarter of the program
//   on_track  — anything else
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

/** Whole days between two dates, for summaries. */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b) - Date.parse(a)) / DAY);
}
