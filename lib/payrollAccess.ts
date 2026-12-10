import type { AuthUser } from "@/services/auth.service";

// Admin / Owner / HR always; other users by payroll.* permissions (same rule as the server)
export function payrollAccess(user: AuthUser | null | undefined) {
  const perms = Array.isArray(user?.permissions) ? (user!.permissions as string[]) : [];
  const full = Boolean(user && (["PLATFORM_ADMIN", "OWNER", "ADMIN", "HR"].includes(user.role) || user.isOwner));
  const canManage = full || perms.includes("payroll.manage");
  const canApprove = full || perms.includes("payroll.approve");
  const canView = full || canManage || canApprove || perms.includes("payroll.view");
  return { canView, canManage, canApprove };
}
