import { describe, expect, it } from "vitest";
import {
  ORDER_LIFECYCLE_FLOW,
  manualOrderSchema,
  parseSocialOrderMessage,
  promoCodeSchema,
} from "../schemas";

describe("Phase 5 — Orders, Social DM Parser & Promo Code Validation", () => {
  it("parses labelled WhatsApp / Instagram DM order messages for Nigerian buyers", () => {
    const dm = `
      Name: Chioma Okafor
      Phone: 0809 888 7766
      Address: 14 Admiralty Way, Lekki Phase 1, Lagos
      2x Adire Silk Boubou (Size Large)
    `;
    const parsed = parseSocialOrderMessage(dm);
    expect(parsed.customer_name).toBe("Chioma Okafor");
    expect(parsed.customer_phone).toBe("08098887766");
    expect(parsed.delivery_address).toBe("14 Admiralty Way, Lekki Phase 1, Lagos");
    expect(parsed.notes).toContain("2x Adire Silk Boubou");
  });

  it("parses unstructured multi-line Nigerian chat messages with +234 phone numbers", () => {
    const dm = `Zainab Ibrahim
+234 803 333 4444
22 Aminu Kano Crescent, Wuse 2, Abuja
Please deliver before 2pm`;
    const parsed = parseSocialOrderMessage(dm);
    expect(parsed.customer_name).toBe("Zainab Ibrahim");
    expect(parsed.customer_phone).toBe("+2348033334444");
    expect(parsed.delivery_address).toContain("Wuse 2, Abuja");
    expect(parsed.notes).toContain("Please deliver before 2pm");
  });

  it("enforces complete Section 9 canonical order lifecycle flow", () => {
    expect(ORDER_LIFECYCLE_FLOW).toEqual([
      "NEW_ORDER",
      "AWAITING_CONFIRMATION",
      "CONFIRMED",
      "PROCESSING",
      "READY_FOR_DISPATCH",
      "OUT_FOR_DELIVERY",
      "DELIVERED",
    ]);
  });

  it("validates manual orders and rejects percentage promo codes above 100%", () => {
    const validOrder = manualOrderSchema.safeParse({
      customer_mode: "NEW",
      customer_name: "Tunde Bakare",
      customer_phone: "08023456789",
      channel: "WHATSAPP",
      status: "NEW_ORDER",
      delivery_fee: 2500,
      delivery_method: "Dispatch Rider",
      items: [{ product_name: "Oud Royale 100ml", unit_price: 35000, quantity: 2 }],
    });
    expect(validOrder.success).toBe(true);

    const invalidPromo = promoCodeSchema.safeParse({
      code: "OVER100",
      discount_type: "PERCENTAGE",
      discount_value: 120,
      min_order_amount: 0,
      is_active: true,
    });
    expect(invalidPromo.success).toBe(false);
  });
});
