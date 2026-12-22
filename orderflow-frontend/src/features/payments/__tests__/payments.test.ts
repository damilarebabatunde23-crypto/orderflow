import { describe, expect, it } from "vitest";
import {
  MANUAL_PAYMENT_METHOD_OPTIONS,
  publicBankTransferSchema,
  recordPaymentSchema,
  recordRefundSchema,
} from "../schemas";

describe("Phase 6 — Payment Verification, Refunds & Bank Transfer Schemas", () => {
  it("excludes PAYSTACK from manual direct COMPLETED payment methods", () => {
    const codes = MANUAL_PAYMENT_METHOD_OPTIONS.map((m) => m.value);
    expect(codes).not.toContain("PAYSTACK");
    expect(codes).toContain("BANK_TRANSFER");
    expect(codes).toContain("COD");
  });

  it("validates manual payment recording and rejects zero or negative amounts", () => {
    const valid = recordPaymentSchema.safeParse({
      order: "9c8f1e6b-1234-4321-8888-111122223333",
      amount: 45000,
      method: "BANK_TRANSFER",
      status: "COMPLETED",
      sender_name: "Adebayo Cole",
      bank_name: "GTBank (Guaranty Trust Bank)",
      provider_reference: "NIP-998877",
    });
    expect(valid.success).toBe(true);

    const zeroAmount = recordPaymentSchema.safeParse({
      order: "9c8f1e6b-1234-4321-8888-111122223333",
      amount: 0,
      method: "COD",
    });
    expect(zeroAmount.success).toBe(false);
  });

  it("requires a clear reason on refund records and validates buyer bank transfer claims", () => {
    const badRefund = recordRefundSchema.safeParse({
      order: "9c8f1e6b-1234-4321-8888-111122223333",
      amount: 15000,
      reason: "no",
    });
    expect(badRefund.success).toBe(false);

    const goodTransferClaim = publicBankTransferSchema.safeParse({
      sender_name: "Chioma Okafor",
      bank_name: "Moniepoint MFB",
      transfer_reference: "MNP-20261222-01",
      amount: 53500,
    });
    expect(goodTransferClaim.success).toBe(true);
  });
});
