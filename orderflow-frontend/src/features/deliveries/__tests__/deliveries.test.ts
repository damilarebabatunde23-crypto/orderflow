import { describe, expect, it } from "vitest";
import {
  DELIVERY_PROVIDER_OPTIONS,
  DELIVERY_STATUS_META,
  createDeliverySchema,
  failureReasonSchema,
} from "../schemas";

describe("Phase 7 — Deliveries, Rider Assignment & Proof Schemas", () => {
  it("supports Nigerian dispatch providers and full delivery status metadata", () => {
    const providers = DELIVERY_PROVIDER_OPTIONS.map((p) => p.value);
    expect(providers).toContain("INTERNAL_RIDER");
    expect(providers).toContain("GIG_LOGISTICS");
    expect(providers).toContain("KWIK");
    expect(providers).toContain("GOKADA");
    expect(DELIVERY_STATUS_META.FAILED.variant).toBe("danger");
    expect(DELIVERY_STATUS_META.DELIVERED.variant).toBe("success");
  });

  it("validates delivery creation and rejects short failure reasons", () => {
    const valid = createDeliverySchema.safeParse({
      order: "9c8f1e6b-1234-4321-8888-111122223333",
      provider_type: "INTERNAL_RIDER",
      delivery_charge: 2500,
      rider_payout_cost: 1500,
    });
    expect(valid.success).toBe(true);

    const badFail = failureReasonSchema.safeParse({ failure_reason: "no" });
    expect(badFail.success).toBe(false);

    const goodFail = failureReasonSchema.safeParse({
      failure_reason: "Recipient phone unreachable after 3 calls",
    });
    expect(goodFail.success).toBe(true);
  });
});
