import { describe, expect, it } from "vitest";
import { guestCheckoutSchema, storefrontSettingsSchema } from "../schemas";

describe("Phase 4 storefront & guest checkout schemas", () => {
  it("requires delivery state and street address for doorstep delivery", () => {
    const missingAddr = guestCheckoutSchema.safeParse({
      customer_name: "Chioma Nwosu",
      customer_phone: "+2348012345678",
      fulfillment_type: "DELIVERY",
      delivery_state: "Lagos",
      delivery_address: "",
    });
    expect(missingAddr.success).toBe(false);

    const validDelivery = guestCheckoutSchema.safeParse({
      customer_name: "Chioma Nwosu",
      customer_phone: "+2348012345678",
      fulfillment_type: "DELIVERY",
      delivery_state: "Lagos",
      delivery_city: "Lekki",
      delivery_address: "12 Admiralty Way, Lekki Phase 1",
    });
    expect(validDelivery.success).toBe(true);
  });

  it("allows store pickup checkout without a street delivery address", () => {
    const pickup = guestCheckoutSchema.safeParse({
      customer_name: "Tunde Bakare",
      customer_phone: "+2348099887766",
      fulfillment_type: "PICKUP",
    });
    expect(pickup.success).toBe(true);
  });

  it("validates storefront customization settings and hex accent colors", () => {
    expect(
      storefrontSettingsSchema.safeParse({
        tagline: "Authentic Nigerian Streetwear",
        accent_color: "#5B21B6",
        delivery_fee_flat: 2500,
        free_delivery_threshold: 80000,
        is_published: true,
      }).success
    ).toBe(true);

    expect(
      storefrontSettingsSchema.safeParse({
        accent_color: "not-a-hex",
      }).success
    ).toBe(false);
  });
});
