import Link from "next/link";
import type { Metadata } from "next";
import { Archive, FolderKanban, CircleAlert, FunnelIcon } from "@/components/ui/icons";
import { FilterPills, PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { WorkVsTime } from "@/components/projects/progress";
import { NewProjectButton } from "@/components/projects/project-dialogs";
import { StatusBadge } from "@/components/ui/status-badge";
import { Badge } from "@/components/ui/badge";
import { ProgramLeadFilter } from "@/components/projects/lead-filter";
import { getMembers, getOrgContext, initials } from "@/lib/org";
import { rankOf } from "@/lib/roles";
import { allRows } from "@/lib/all-rows";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/dates";
import { lower } from "@/lib/terminology/t";
import { healthReason, programHealth, timeUsed, type Health } from "@/lib/program-health";

export async function generateMetadata({ params }: PageProps<"/[orgSlug]/projects">): Promise<Metadata> {
  const { t } = await getOrgContext((await params).orgSlug);
  return { title: t("project", "other") };
}

type View = "all" | "active" | "planning" | "closed";
const VIEWS: View[] = ["all", "active", "planning", "closed"];

export default async function ProjectsPage({ params, searchParams }: PageProps<"/[orgSlug]/projects">) {
  const { orgSlug } = await params;
  const sp = await searchParams;
  const ctx = await getOrgContext(orgSlug);
  const { t, org, base, today } = ctx;
  // "archived" was this view's old name
  const view: View = sp.view === "archived" ? "closed" : VIEWS.includes(sp.view as View) ? (sp.view as View) : "all";
  const who = sp.who === "mine" ? "mine" : sp.who === "attention" ? "attention" : "all";
  const leadFilter = typeof sp.lead === "string" ? sp.lead : null;
  const supabase = await createClient();

  const [{ data: projects, error }, tasks, { data: leadRows }, members, rosters] = await Promise.all([
    supabase
      .from("projects")
      .select("id, name, description, status, start_date, end_date, tracks_participants")
      .eq("organization_id", org.id)
      .order("name"),
    allRows((from, to) =>
      supabase
        .from("tasks")
        .select("project_id, status, due_date")
        .eq("organization_id", org.id)
        .not("project_id", "is", null)
        .order("id")
        .range(from, to),
    ),
    supabase.from("project_members").select("project_id, membership_id").eq("organization_id", org.id).eq("role", "lead"),
    getMembers(org.id),
    // participant rows are only readable by those who may see rosters (RLS)
    ctx.canManage
      ? allRows((from, to) =>
          supabase
            .from("participant_programs")
            .select("project_id")
            .eq("organization_id", org.id)
            .order("project_id")
            .order("participant_id")
            .range(from, to),
        )
      : Promise.resolve([]),
  ]);
  if (error) throw error;

  const work = new Map<string, { done: number; total: number; overdue: number }>();
  for (const task of tasks) {
    const entry = work.get(task.project_id!) ?? { done: 0, total: 0, overdue: 0 };
    entry.total += 1;
    if (task.status === "done") entry.done += 1;
    else if (task.due_date && task.due_date < today) entry.overdue += 1;
    work.set(task.project_id!, entry);
  }
  const memberById = new Map(members.map((m) => [m.id, m]));
  const leads = new Map<string, { membershipId: string; name: string }[]>();
  for (const row of leadRows ?? []) {
    const m = memberById.get(row.membership_id);
    if (m) leads.set(row.project_id, [...(leads.get(row.project_id) ?? []), { membershipId: m.id, name: m.name }]);
  }
  const participants = new Map<string, number>();
  for (const row of rosters) participants.set(row.project_id, (participants.get(row.project_id) ?? 0) + 1);

  const rows = (projects ?? []).map((p) => {
    const w = work.get(p.id) ?? { done: 0, total: 0, overdue: 0 };
    const closed = p.status === "archived";
    const input = { today, start: p.start_date, end: p.end_date, done: w.done, total: w.total, overdueTasks: w.overdue };
    const health: Health | null = closed ? null : programHealth(input);
    return {
      ...p,
      ...w,
      closed,
      health,
      reason: health ? healthReason(input, health, formatDate) : null,
      timeUsed: closed ? null : timeUsed(input),
      leads: leads.get(p.id) ?? [],
    };
  });
  const inView = (r: (typeof rows)[number], v: View) =>
    v === "all" ? !r.closed : v === "closed" ? r.closed : v === "planning" ? r.health === "planning" : !r.closed && r.health !== "planning";
  const counts = Object.fromEntries(VIEWS.map((v) => [v, rows.filter((r) => inView(r, v)).length])) as Record<View, number>;
  const shown = rows
    .filter((r) => inView(r, view))
    .filter((r) => (who === "mine" ? r.leads.some((l) => l.membershipId === ctx.membershipId) : true))
    .filter((r) => (who === "attention" ? r.health === "overdue" || r.health === "at_risk" : true))
    .filter((r) => (leadFilter ? r.leads.some((l) => l.membershipId === leadFilter) : true));

  const plural = t("project", "other");
  const one = lower(t("project"));
  const canCreate = rankOf(ctx.role) >= rankOf("admin");
  const href = (next: { view?: View; who?: string; lead?: string | null }) => {
    const q = new URLSearchParams();
    const v = next.view ?? view;
    const w = next.who ?? who;
    const l = next.lead === undefined ? leadFilter : next.lead;
    if (v !== "all") q.set("view", v);
    if (w !== "all") q.set("who", w);
    if (l) q.set("lead", l);
    const s = q.toString();
    return `${base}/projects${s ? `?${s}` : ""}`;
  };
  const leadOptions = members
    .filter((m) => (leadRows ?? []).some((r) => r.membership_id === m.id))
    .map((m) => ({ id: m.id, name: m.name, href: href({ lead: m.id }) }));
  const viewLabel: Record<View, string> = {
    all: "All",
    active: t("status.active"),
    planning: t("health.planning"),
    closed: "Closed",
  };
  const showParticipants = ctx.canManage;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        summary={`${counts.active} ${lower(t("status.active"))} · ${counts.planning} ${lower(t("health.planning"))}`}
        title={plural}
        tabsLabel={`${plural} views`}
        tabs={VIEWS.map((v) => ({ label: viewLabel[v], count: counts[v], href: href({ view: v }), active: view === v }))}
        filters={
          <FilterPills
            label={`Which ${lower(plural)}`}
            pills={[
              // each is a toggle: choosing the one that's on turns it off (D128)
              { label: "Mine", href: href({ who: who === "mine" ? "all" : "mine" }), active: who === "mine" },
              {
                label: "Needs attention",
                href: href({ who: who === "attention" ? "all" : "attention" }),
                active: who === "attention",
                icon: <CircleAlert aria-hidden className="size-4" />,
              },
            ]}
          />
        }
        actions={
          <>
            <ProgramLeadFilter
              label="Filter by person in charge"
              options={leadOptions}
              current={leadFilter}
              clearHref={href({ lead: null })}
              icon={<FunnelIcon aria-hidden className="size-5" />}
            />
            {canCreate ? <NewProjectButton organizationId={org.id} defaultOpen={sp.new === "1"} /> : null}
          </>
        }
      />


      {shown.length === 0 ? (
        rows.length === 0 ? (
          <EmptyState
            icon={<FolderKanban />}
            illustration="projects"
            title={`No ${lower(plural)} yet`}
          >
            {plural} group your {lower(t("task", "other"))}, {lower(t("event", "other"))} and {lower(t("document", "other"))}.{" "}
            {canCreate ? `Use Add ${one} to create the first one.` : `You'll see the ones you're added to here.`}
          </EmptyState>
        ) : (
          <EmptyState icon={view === "closed" ? <Archive /> : <FolderKanban />} title={`No ${lower(plural)} here`}>
            {view === "closed"
              ? `When you archive a ${one}, it moves here with all of its ${lower(t("task", "other"))}, and can be restored at any time.`
              : `Nothing matches these filters. Try All.`}
          </EmptyState>
        )
      ) : (
        <div className="overflow-x-auto rounded-xl border border-rule bg-panel px-4 sm:px-6">
          <table className="w-full min-w-[820px] border-collapse text-left">
            <caption className="sr-only">
              {viewLabel[view]} {lower(plural)}
            </caption>
            <thead>
              <tr className="border-b border-rule font-heading text-[0.95rem] text-ink-muted">
                <th scope="col" className="py-4 pr-4 pl-4 font-semibold">{t("project")}</th>
                <th scope="col" className="py-4 pr-4 font-semibold">In charge</th>
                {showParticipants ? <th scope="col" className="py-4 pr-4 font-semibold">{t("participant", "other")}</th> : null}
                <th scope="col" className="py-4 pr-4 font-semibold">Progress</th>
                <th scope="col" className="py-4 text-right font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((p) => {
                const lead = p.leads[0];
                return (
                  <tr key={p.id} className="border-b border-rule last:border-0 hover:bg-alt">
                    <th scope="row" className="py-4 pr-4 pl-4 font-normal">
                      <Link href={`${base}/projects/${p.id}`} className="font-heading text-[1.1rem] font-bold hover:underline">
                        {p.name}
                      </Link>
                      <p className="mt-0.5 text-ink-muted">
                        {p.start_date && p.end_date
                          ? `${formatDate(p.start_date)} to ${formatDate(p.end_date)}`
                          : p.start_date
                            ? `From ${formatDate(p.start_date)}`
                            : p.end_date
                              ? `Until ${formatDate(p.end_date)}`
                              : "No dates set"}
                      </p>
                    </th>
                    <td className="py-4 pr-4">
                      {lead ? (
                        <span className="flex items-center gap-3">
                          <span aria-hidden className="inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-rule bg-alt font-heading text-xs font-bold">
                            {initials(lead.name)}
                          </span>
                          <span>
                            {lead.name}
                            {p.leads.length > 1 ? <span className="text-ink-muted"> +{p.leads.length - 1}</span> : null}
                          </span>
                        </span>
                      ) : (
                        <span className="text-ink-muted">None</span>
                      )}
                    </td>
                    {showParticipants ? (
                      <td className="py-4 pr-4 tabular-nums">
                        {p.tracks_participants ? participants.get(p.id) ?? 0 : <span className="text-ink-muted">Not tracked</span>}
                      </td>
                    ) : null}
                    <td className="py-4 pr-4">
                      <WorkVsTime
                        done={p.done}
                        total={p.total}
                        timeUsed={p.timeUsed}
                        label={`${p.name} progress`}
                        taskWord={lower(t("task", "other"))}
                      />
                    </td>
                    <td className="py-4 text-right">
                      {p.health ? (
                        <span className="flex flex-col items-end gap-1">
                          <StatusBadge health={p.health} label={t(`health.${p.health}`)} />
                          <span className="text-sm text-ink-muted">{p.reason}</span>
                        </span>
                      ) : (
                        <Badge variant="quiet" icon={<Archive aria-hidden className="size-3.5" />}>
                          {t("status.archived")}
                        </Badge>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
