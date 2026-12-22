import { describe, expect, it } from "vitest";
import { getActiveBusiness, hasPermission } from "../permissions";
import { formatMoney } from "../utils";
import type { User } from "@/types/api";

const sampleUser: User = {
  id: "u-1",
  email: "sales@larasfashion.ng",
  username: "sales1",
  first_name: "Chidi",
  last_name: "Okafor",
  full_name: "Chidi Okafor",
  role: "SALES_STAFF",
  is_platform_admin: false,
  phone: "+2348012345678",
  avatar_url: "",
  is_active: true,
  is_verified: true,
  created_at: "2026-12-21T00:00:00Z",
  businesses: [
    {
      id: "biz-1",
      name: "Lara's Fashion",
      slug: "laras-fashion",
      role: "SALES",
      currency: "NGN",
      timezone: "Africa/Lagos",
      onboarding_completed: true,
      permissions: ["orders.view", "orders.create", "customers.manage", "products.view"],
    },
  ],
};

describe("Phase 1 permissions & money utils", () => {
  it("grants only role-authorized capabilities to Sales Staff", () => {
    const biz = getActiveBusiness(sampleUser);
    expect(hasPermission(sampleUser, biz, "orders.create")).toBe(true);
    expect(hasPermission(sampleUser, biz, "products.manage")).toBe(false);
    expect(hasPermission(sampleUser, biz, "employees.manage")).toBe(false);
  });

  it("grants all permissions to Platform Super Admin", () => {
    const superAdmin: User = { ...sampleUser, is_platform_admin: true, role: "PLATFORM_ADMIN" };
    expect(hasPermission(superAdmin, null, "employees.manage")).toBe(true);
  });

  it("formats Nigerian Naira cleanly", () => {
    const formatted = formatMoney(25000, "NGN");
    expect(formatted).toContain("25,000.00");
  });
});
