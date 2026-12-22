import { describe, expect, it } from "vitest";
import { DATE_RANGE_PRESETS, EXPENSE_TYPE_OPTIONS, expenseFormSchema } from "../schemas";

describe("Phase 8 — Expenses & Analytics Date Filter Schemas", () => {
  it("provides all Section 6 dashboard date presets and operating expense types", () => {
    const presets = DATE_RANGE_PRESETS.map((p) => p.value);
    expect(presets).toEqual(["today", "7d", "30d", "this_month", "last_month", "custom"]);

    const types = EXPENSE_TYPE_OPTIONS.map((t) => t.value);
    expect(types).toContain("DELIVERY");
    expect(types).toContain("PACKAGING");
    expect(types).toContain("ADVERTISING");
    expect(types).toContain("GATEWAY_FEE");
  });

  it("validates expense entries and rejects zero or negative amounts", () => {
    const valid = expenseFormSchema.safeParse({
      title: "Branded Nylon Bags (500 pcs)",
      expense_type: "PACKAGING",
      amount: 18500,
      expense_date: "2026-12-22",
      vendor_name: "Balogun Packaging Co.",
      payment_method: "BANK_TRANSFER",
    });
    expect(valid.success).toBe(true);

    const invalid = expenseFormSchema.safeParse({
      title: "Invalid Expense",
      expense_type: "OTHER",
      amount: -500,
      expense_date: "2026-12-22",
    });
    expect(invalid.success).toBe(false);
  });
});
