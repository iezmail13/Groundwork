import { cookies } from "next/headers";
import type { Metadata } from "next";
import { Sidebar } from "@/components/shell/sidebar";
import { ClientCookies } from "@/components/shell/client-cookies";
import { TerminologyProvider } from "@/lib/terminology/context";
import { ViewerProvider } from "@/lib/viewer";
import { getOrgContext, initials, requireUser } from "@/lib/org";
import { getAttendancePrograms } from "@/lib/participants";
import { getMaintenance } from "@/lib/maintenance-request";
import { ScheduledMaintenanceBanner } from "@/components/maintenance/notices";
import { getProjectOptions } from "@/lib/queries";
import { TopBar } from "@/components/shell/top-bar";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { getBranding } from "@/lib/branding";
import { UndoToastProvider } from "@/components/ui/undo-toast";
import { canManageOrg, rankOf } from "@/lib/roles";
import { NotificationBell } from "@/components/shell/notification-bell";
import { ActivityMenu } from "@/components/shell/activity-menu";
import { PresenceProvider } from "@/components/people/presence";
import { getUnreadCount, queueDueNotifications } from "@/lib/notifications";
import { ChatProvider } from "@/components/chat/chat";
import { getChatUnread } from "@/lib/chat";
import { DemoBanner } from "@/components/demo/demo-banner";
import { PageTabs } from "@/components/shell/page-tabs";
import { SearchButton } from "@/components/shell/search-dialog";
import { AccountMenu, HelpButton, QuickAdd } from "@/components/shell/top-bar-controls";
import { getShellCounts } from "@/lib/shell-counts";

export async function generateMetadata({ params }: LayoutProps<"/[orgSlug]">): Promise<Metadata> {
  const { orgSlug } = await params;
  const ctx = await getOrgContext(orgSlug);
  return { title: { default: ctx.org.name, template: `%s · ${ctx.org.name}` } };
}

export default async function OrgLayout({ children, params }: LayoutProps<"/[orgSlug]">) {
  const { orgSlug } = await params;
  const ctx = await getOrgContext(orgSlug);
  const { supabase } = await requireUser();
  // work due tomorrow or overdue becomes a notification when they next open the app (D103)
  await queueDueNotifications(ctx.org.id, ctx.today);

  const [{ data: memberships }, { data: profile }, programs, cookieStore, attendancePrograms, maintenance, branding] = await Promise.all([
    supabase
      .from("memberships")
      .select("organization:organizations(name, slug)")
      .eq("user_id", ctx.userId)
      .order("created_at"),
    supabase.from("profiles").select("full_name, email, presence_mode").eq("id", ctx.userId).maybeSingle(),
    // the active programs the viewer can see (RLS), for the sidebar
    getProjectOptions(ctx.org.id),
    cookies(),
    getAttendancePrograms(ctx.org.id),
    getMaintenance(),
    getBranding(ctx.org, ctx.userId),
  ]);
  const [unread, chatUnread, counts] = await Promise.all([getUnreadCount(ctx.org.id), getChatUnread(ctx), getShellCounts(ctx)]);

  const orgs = (memberships ?? [])
    .map((m) => m.organization)
    .filter((o): o is { name: string; slug: string } => Boolean(o));
  const name = profile?.full_name || profile?.email || ctx.userEmail;

  const userInfo = { userId: ctx.userId, name, email: profile?.email ?? ctx.userEmail, initials: initials(name) };
  const roleLabel = ctx.t(`role.${ctx.role}`);
  const flags = { showAttendance: attendancePrograms.length > 0 || rankOf(ctx.role) >= rankOf("manager"), showFunds: canManageOrg(ctx.role) };
  const actions = (
    <>
      <QuickAdd base={ctx.base} canCreateProject={rankOf(ctx.role) >= rankOf("admin")} canWrite={rankOf(ctx.role) >= rankOf("staff")} />
      <HelpButton base={ctx.base} />
      <ActivityMenu orgSlug={ctx.org.slug} />
      <NotificationBell orgSlug={ctx.org.slug} initialUnread={unread} />
      <ThemeToggle initial={branding.themeMode} />
      <AccountMenu user={userInfo} base={ctx.base} roleLabel={roleLabel} />
    </>
  );

  return (
    <div className="min-h-dvh bg-canvas text-ink" data-illustrations={branding.showIllustrations ? "on" : "off"}>
      {/* the org's or the viewer's accent, already contrast-checked for both modes (D84, D85) */}
      {branding.accentCss ? <style>{branding.accentCss}</style> : null}
      <TerminologyProvider labels={ctx.labels}>
      <ViewerProvider viewer={{ userId: ctx.userId, role: ctx.role, membershipId: ctx.membershipId }}>
      <PresenceProvider organizationId={ctx.org.id} userId={ctx.userId} mode={profile?.presence_mode ?? "auto"}>
      <ChatProvider orgSlug={ctx.org.slug} userId={ctx.userId} initialUnread={chatUnread}>
      <UndoToastProvider>
        <ClientCookies tz={ctx.tz} orgSlug={ctx.org.slug} themeMode={branding.themeMode} />
        <a
          href="#main"
          className="sr-only-focusable fixed top-2 left-2 z-[60] rounded-md bg-accent px-3 py-2 font-semibold text-on-accent"
        >
          Skip to content
        </a>
        <div className="flex min-h-dvh flex-col bg-canvas min-[900px]:flex-row">
          <Sidebar
            org={{ name: ctx.org.name, slug: ctx.org.slug }}
            logo={branding.logoUrl ? { url: branding.logoUrl, darkUrl: branding.logoDarkUrl } : null}
            mobileActions={
              <>
                <SearchButton orgSlug={ctx.org.slug} compact />
                <ActivityMenu orgSlug={ctx.org.slug} onRail />
                <NotificationBell orgSlug={ctx.org.slug} initialUnread={unread} onRail />
                <ThemeToggle initial={branding.themeMode} onRail />
              </>
            }
            orgs={orgs}
            user={{ name, email: profile?.email ?? ctx.userEmail, initials: initials(name) }}
            programs={programs}
            showAttendance={flags.showAttendance}
            showFunds={flags.showFunds}
            roleLabel={roleLabel}
            counts={{ projects: programs.length, ...counts }}
            initialCollapsed={cookieStore.get("sidebar")?.value === "collapsed"}
          />
          <div className="flex min-w-0 flex-1 flex-col">
            {ctx.org.demo_expires_at ? <DemoBanner expiresAt={ctx.org.demo_expires_at} /> : null}
            <TopBar
              tabs={<PageTabs orgSlug={ctx.org.slug} userId={ctx.userId} flags={flags} />}
              search={<SearchButton orgSlug={ctx.org.slug} />}
              actions={actions}
              notice={<ScheduledMaintenanceBanner setting={maintenance} timeZone={ctx.tz} />}
            />
            <main id="main" tabIndex={-1} className="min-w-0 flex-1 px-4 pt-6 pb-16 focus:outline-none sm:px-8 sm:pt-8">
              <div className="mx-auto max-w-[1500px]">{children}</div>
            </main>
          </div>
        </div>
      </UndoToastProvider>
      </ChatProvider>
      </PresenceProvider>
      </ViewerProvider>
      </TerminologyProvider>
    </div>
  );
}
