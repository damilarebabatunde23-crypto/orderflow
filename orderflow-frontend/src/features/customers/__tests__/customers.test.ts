import { describe, expect, it } from "vitest";
import { CUSTOMER_SEGMENT_META, customerFormSchema, customerNoteSchema } from "../schemas";

describe("Phase 5 — Customer CRM Schemas & Segments", () => {
  it("defines all 5 CRM customer segments", () => {
    expect(Object.keys(CUSTOMER_SEGMENT_META)).toEqual([
      "NEW",
      "REGULAR",
      "VIP",
      "WHOLESALE",
      "AT_RISK",
    ]);
  });

  it("validates Nigerian customer profile creation and rejects empty CRM notes", () => {
    const valid = customerFormSchema.safeParse({
      full_name: "Zainab Ibrahim",
      phone: "+2348033334444",
      email: "zainab@client.ng",
      state: "FCT - Abuja",
      city: "Wuse 2",
      segment: "VIP",
      whatsapp_opt_in: true,
      marketing_opt_in: false,
    });
    expect(valid.success).toBe(true);

    const emptyNote = customerNoteSchema.safeParse({ body: " " });
    expect(emptyNote.success).toBe(false);
  });
});
