import { CircleCheck as CheckCircleIcon, CompassIcon, OctagonAlert, TriangleAlert } from "@/components/ui/icons";
import type { Health } from "@/lib/program-health";

/**
 * A program's status badge (D119): its own icon and word, never colour alone.
 * Filled badges are reserved for problems: At risk is filled orange and
 * Overdue filled red; On track is outlined green and Planning outlined blue.
 */
export function StatusBadge({ health, label }: { health: Health; label: string }) {
  const style = {
    on_track: { className: "border-good text-good-ink", Icon: CheckCircleIcon },
    planning: { className: "border-accent text-accent", Icon: CompassIcon },
    at_risk: { className: "border-risk bg-risk text-on-risk", Icon: TriangleAlert },
    overdue: { className: "border-bad bg-bad text-on-bad", Icon: OctagonAlert },
  }[health];
  return (
    <span
      data-health={health}
      className={`inline-flex items-center gap-1.5 rounded-full border-[1.5px] px-3 py-1 font-heading text-[0.95rem] font-bold whitespace-nowrap ${style.className}`}
    >
      <style.Icon aria-hidden weight="bold" className="size-4 shrink-0" />
      {label}
    </span>
  );
}

/** The 3px left edge on overdue and at-risk rows, in the matching colour. */
export function healthEdge(health: Health): string {
  return health === "overdue" ? "border-l-bad" : health === "at_risk" ? "border-l-risk" : "border-l-transparent";
}
