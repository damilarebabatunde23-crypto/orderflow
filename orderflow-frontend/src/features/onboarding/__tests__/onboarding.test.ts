import { describe, expect, it } from "vitest";
import { workspaceProfileSchema } from "../schemas";
import { NIGERIAN_STATES } from "../constants";
import { inviteEmployeeSchema } from "@/features/employees/schemas";

describe("Phase 2 onboarding & employee schemas", () => {
  it("includes all 36 Nigerian states plus FCT - Abuja", () => {
    expect(NIGERIAN_STATES.length).toBe(37);
    expect(NIGERIAN_STATES).toContain("Lagos");
    expect(NIGERIAN_STATES).toContain("FCT - Abuja");
  });

  it("validates a complete Nigerian vendor onboarding profile", () => {
    const parsed = workspaceProfileSchema.safeParse({
      name: "Lara's Fashion",
      slug: "laras-fashion",
      category: "Fashion & Apparel",
      description: "Bespoke Ankara & ready-to-wear outfits in Lagos.",
      phone: "+2348012345678",
      email: "orders@larasfashion.ng",
      address: "14 Admiralty Way",
      state: "Lagos",
      city: "Lekki",
      currency: "NGN",
      timezone: "Africa/Lagos",
      default_within_city_fee: 2500,
      default_interstate_fee: 5000,
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects invalid storefront slugs containing spaces or uppercase characters", () => {
    const parsed = workspaceProfileSchema.safeParse({
      name: "Lara's Fashion",
      slug: "Laras Fashion!",
      category: "Fashion & Apparel",
      phone: "+2348012345678",
      email: "orders@larasfashion.ng",
      address: "14 Admiralty Way",
      state: "Lagos",
      city: "Lekki",
    });
    expect(parsed.success).toBe(false);
  });

  it("validates employee invitations across all operational roles", () => {
    for (const role of ["MANAGER", "SALES", "INVENTORY", "DELIVERY"] as const) {
      const res = inviteEmployeeSchema.safeParse({
        email: `${role.toLowerCase()}@larasfashion.ng`,
        first_name: "Ada",
        last_name: "Obi",
        role,
        password: "StaffPassword123!",
      });
      expect(res.success).toBe(true);
    }
  });
});
