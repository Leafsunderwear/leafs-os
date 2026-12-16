/**
 * Client-side mirror of the permission model, used ONLY to decide what to show.
 * The database enforces access (RLS + app.has_permission); hiding a link here is convenience, not security.
 */
export interface Grant {
  permission: string;
  departmentId: string | null; // null = company-wide
}

export class Access {
  constructor(private readonly grants: Grant[]) {}

  get isSuperAdmin() {
    return this.grants.some((g) => g.permission === "*");
  }

  /** Holds the permission company-wide, or in `departmentId` when given. */
  can(permission: string, departmentId?: string | null): boolean {
    return this.grants.some(
      (g) =>
        (g.permission === permission || g.permission === "*") &&
        // A Super Admin ('*') holds every permission in every department, whatever department the role is linked to.
        (g.permission === "*" || g.departmentId === null || (departmentId != null && g.departmentId === departmentId)),
    );
  }

  /** Holds the permission in at least one scope. */
  canAnywhere(permission: string): boolean {
    return this.grants.some((g) => g.permission === permission || g.permission === "*");
  }

  canAny(permissions: string[]): boolean {
    return permissions.some((p) => this.canAnywhere(p));
  }
}
