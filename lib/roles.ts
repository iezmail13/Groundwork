import type { Database } from "@/lib/supabase/database.types";

// The organization role ladder, mirroring role_rank(), can_grant_role() and
// can_manage_member() in the database. RLS is what enforces it; these let the
// UI offer only the choices the database will accept.

export type Role = Database["public"]["Enums"]["member_role"];

/** Highest first, the order role pickers list them in. */
export const ROLES = ["owner", "manager", "admin", "staff", "viewer"] as const satisfies readonly Role[];

const RANKS: Record<Role, number> = { owner: 4, manager: 3, admin: 2, staff: 1, viewer: 0 };

export function rankOf(role: Role): number {
  return RANKS[role];
}

/** Viewers are read-only everywhere (D119); everyone else can add and change work. */
export function canWrite(viewer: Role): boolean {
  return viewer !== "viewer";
}

/** Owners and managers handle settings, members and invitations. */
export function canManageOrg(viewer: Role): boolean {
  return rankOf(viewer) >= RANKS.manager;
}

/** Owners can give any role; managers only roles below their own. */
export function canGrant(viewer: Role, role: Role): boolean {
  if (viewer === "owner") return true;
  if (viewer === "manager") return rankOf(role) < RANKS.manager;
  return false;
}

/** Owners can change or remove anyone; managers only people ranked below them. */
export function canManageMember(viewer: Role, target: Role): boolean {
  return canGrant(viewer, target);
}

/** The roles this viewer can hand out, highest first. */
export function grantableRoles(viewer: Role): Role[] {
  return ROLES.filter((r) => canGrant(viewer, r));
}

// Project roles, mirroring project_role_rank(), project_rank_ceiling() and
// can_grant_project_role(). Owners act as lead on every project.

export type ProjectRole = Database["public"]["Enums"]["project_role"];

export const PROJECT_ROLES = ["lead", "admin", "staff"] as const satisfies readonly ProjectRole[];

const PROJECT_RANKS: Record<ProjectRole, number> = { lead: 3, admin: 2, staff: 1 };

export function projectRankOf(role: ProjectRole): number {
  return PROJECT_RANKS[role];
}

/** The highest project role an org role allows: managers and owners lead, admins administer, staff stay staff. */
export function projectCeiling(orgRole: Role): number {
  // viewers sit on a project as staff so they can see it; the database keeps them read-only
  return Math.max(1, Math.min(rankOf(orgRole), 3));
}

/**
 * The project roles someone with `myProjectRank` on a project can give a
 * person holding `orgRole`: leads (and owners) any role, project admins only
 * staff, all within the person's ceiling. Highest first.
 */
export function grantableProjectRoles(myProjectRank: number, orgRole: Role): ProjectRole[] {
  const allowed = PROJECT_ROLES.filter((r) => myProjectRank >= 3 || (myProjectRank === 2 && r === "staff"));
  return allowed.filter((r) => projectRankOf(r) <= projectCeiling(orgRole));
}

/** Whether someone with `myProjectRank` may change or remove a person holding `role` on the project. */
export function canManageProjectMember(myProjectRank: number, role: ProjectRole): boolean {
  return myProjectRank >= 3 || (myProjectRank === 2 && role === "staff");
}

// Creator protection, mirroring outranked_by_creator() and guard_creator_rank().
// What someone made can't be changed by anyone ranked below the role they held
// when they made it, except by its creator; a task's assignee may still move it.

export type Viewer = { userId: string; role: Role; membershipId: string };

export function outrankedByCreator(viewer: Viewer, creatorId: string | null, creatorRole: Role | null): boolean {
  return creatorRole !== null && creatorId !== viewer.userId && rankOf(viewer.role) < rankOf(creatorRole);
}

/** Whether the viewer may move a task between columns and mark it done. */
export function canMoveTask(
  viewer: Viewer,
  task: { created_by: string | null; created_by_role: Role | null; assignees: { membership_id: string | null }[] },
): boolean {
  return (
    !outrankedByCreator(viewer, task.created_by, task.created_by_role) ||
    task.assignees.some((a) => a.membership_id === viewer.membershipId)
  );
}
