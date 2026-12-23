"use client";

import {
  CalendarDays,
  ChalkboardSimpleIcon,
  ChartNoAxesColumn,
  ClipboardCheck,
  FileText,
  FolderKanban,
  LayoutDashboard,
  ListChecks,
  MessageSquareText,
  MessagesSquare,
  PiggyBank,
  Receipt,
  Settings,
  type IconType,
} from "@/components/ui/icons";
import type { Translate } from "@/lib/terminology/t";

/** One of the app's pages, as the sidebar, the tab strip and its page picker name it (D119). */
export type Section = {
  key: string;
  label: string;
  icon: IconType;
  /** Shown only when the viewer may open it. */
  visible: boolean;
};

export type SectionFlags = { showAttendance: boolean; showFunds: boolean };

/** Every section, in sidebar order. Finances (Funds, Spending) keeps its own group. */
export function sections(t: Translate, flags: SectionFlags): Section[] {
  return [
    { key: "dashboard", label: t("section.dashboard"), icon: LayoutDashboard, visible: true },
    { key: "projects", label: t("project", "other"), icon: FolderKanban, visible: true },
    { key: "tasks", label: t("task", "other"), icon: ListChecks, visible: true },
    { key: "calendar", label: t("section.calendar"), icon: CalendarDays, visible: true },
    { key: "documents", label: t("document", "other"), icon: FileText, visible: true },
    { key: "whiteboards", label: t("whiteboard", "other"), icon: ChalkboardSimpleIcon, visible: true },
    { key: "attendance", label: t("section.attendance"), icon: ClipboardCheck, visible: flags.showAttendance },
    { key: "discussions", label: t("section.discussions"), icon: MessageSquareText, visible: true },
    { key: "chat", label: t("section.chat"), icon: MessagesSquare, visible: true },
    { key: "reports", label: t("section.reports"), icon: ChartNoAxesColumn, visible: true },
    { key: "funds", label: t("section.funds"), icon: PiggyBank, visible: flags.showFunds },
    { key: "spending", label: t("section.spending"), icon: Receipt, visible: true },
    { key: "settings", label: t("section.settings"), icon: Settings, visible: true },
  ];
}

/** The section a path belongs to: `/acme/projects/123` → "projects". */
export function sectionKeyOf(pathname: string): string {
  return pathname.split("/")[2] ?? "dashboard";
}

/**
 * Each section's icon colour, so a page is recognisable at a glance in the
 * sidebar and the tab strip. The cursor palette is used because it is the
 * one set of non-meaning colours that passes 3:1 in both modes; the labels
 * still say what each is.
 */
const SECTION_COLOR: Record<string, string> = {
  dashboard: "text-cursor-1",
  projects: "text-cursor-2",
  tasks: "text-cursor-3",
  calendar: "text-cursor-4",
  documents: "text-cursor-5",
  whiteboards: "text-cursor-1",
  attendance: "text-cursor-2",
  discussions: "text-cursor-3",
  chat: "text-cursor-4",
  reports: "text-cursor-5",
  finances: "text-cursor-3",
  funds: "text-cursor-3",
  spending: "text-cursor-3",
  settings: "text-cursor-6",
};

export function sectionColor(key: string): string {
  return SECTION_COLOR[key] ?? "text-cursor-6";
}
