import type { BusinessSummary, PermissionCode, User, WorkspaceRole } from "@/types/api";

export const ROLE_LABELS: Record<WorkspaceRole | "PLATFORM_ADMIN" | "CUSTOMER", string> = {
  PLATFORM_ADMIN: "Platform Super Admin",
  OWNER: "Business Owner",
  MANAGER: "Business Manager",
  SALES: "Sales Staff",
  INVENTORY: "Inventory Staff",
  DELIVERY: "Delivery Personnel",
  STAFF: "Business Staff",
  CUSTOMER: "Customer",
};

export function getActiveBusiness(
  user: User | null,
  activeBusinessId?: string | null
): BusinessSummary | null {
  if (!user || !user.businesses?.length) return null;
  if (activeBusinessId) {
    const found = user.businesses.find((b) => b.id === activeBusinessId);
    if (found) return found;
  }
  return user.businesses[0];
}

export function hasPermission(
  user: User | null,
  activeBusiness: BusinessSummary | null,
  code: PermissionCode
): boolean {
  if (!user) return false;
  if (user.is_platform_admin) return true;
  if (!activeBusiness) return false;
  return activeBusiness.permissions?.includes(code) ?? false;
}
