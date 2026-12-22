import { describe, expect, it } from "vitest";
import {
  categorySchema,
  productFormSchema,
  stockAdjustmentSchema,
} from "../schemas";

describe("Phase 3 product & inventory schemas", () => {
  it("validates product creation with selling price, purchase cost (COGS), and variations", () => {
    const res = productFormSchema.safeParse({
      name: "Adire Silk Two-Piece",
      sku: "LF-ADR-01",
      base_price: 35000,
      cost_price: 21000,
      discount_type: "PERCENTAGE",
      discount_value: 10,
      stock_quantity: 15,
      low_stock_threshold: 4,
      status: "ACTIVE",
      is_featured: true,
      variations: [
        { name: "Size", option_value: "Medium", price_adjustment: 0, stock_quantity: 8 },
        { name: "Size", option_value: "Large", price_adjustment: 2000, stock_quantity: 7 },
      ],
    });
    expect(res.success).toBe(true);
  });

  it("rejects zero or negative selling prices", () => {
    const res = productFormSchema.safeParse({
      name: "Invalid Price Item",
      base_price: 0,
      cost_price: 5000,
    });
    expect(res.success).toBe(false);
  });

  it("validates category and stock adjustment inputs", () => {
    expect(categorySchema.safeParse({ name: "Perfumes" }).success).toBe(true);
    expect(
      stockAdjustmentSchema.safeParse({
        product: "prod-uuid-1",
        mode: "ADD",
        amount: 25,
        reason: "RESTOCK",
        reference: "PO-102",
      }).success
    ).toBe(true);
  });
});
