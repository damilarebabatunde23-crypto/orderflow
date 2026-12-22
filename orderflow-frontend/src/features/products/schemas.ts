import { z } from "zod";

export const categorySchema = z.object({
  name: z.string().trim().min(2, "Category name must be at least 2 characters."),
  description: z.string().trim().optional(),
});

export type CategoryFormValues = z.infer<typeof categorySchema>;

export const productVariationSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1, "Option type required (e.g. Size, Color)."),
  option_value: z.string().trim().min(1, "Option value required (e.g. XL, Gold)."),
  sku: z.string().trim().optional(),
  price_adjustment: z.coerce.number().default(0),
  cost_price: z.union([z.coerce.number().min(0), z.literal(""), z.null()]).optional(),
  stock_quantity: z.coerce.number().int().min(0).default(0),
});

export const productFormSchema = z.object({
  name: z.string().trim().min(2, "Product name is required."),
  category: z.string().optional(),
  sku: z.string().trim().optional(),
  description: z.string().trim().optional(),
  base_price: z.coerce.number().positive("Selling price must be greater than zero."),
  cost_price: z.coerce.number().min(0, "Purchase cost cannot be negative.").default(0),
  discount_type: z.enum(["NONE", "PERCENTAGE", "FIXED"]).default("NONE"),
  discount_value: z.coerce.number().min(0).default(0),
  stock_quantity: z.coerce.number().int().min(0).default(0),
  low_stock_threshold: z.coerce.number().int().min(0).default(5),
  status: z.enum(["ACTIVE", "DRAFT", "ARCHIVED"]).default("ACTIVE"),
  is_featured: z.boolean().default(false),
  variations: z.array(productVariationSchema).default([]),
});

export type ProductFormValues = z.infer<typeof productFormSchema>;

export const stockAdjustmentSchema = z.object({
  product: z.string().min(1, "Select a product."),
  variation: z.string().optional(),
  mode: z.enum(["ADD", "SUBTRACT", "EXACT"]).default("ADD"),
  amount: z.coerce.number().int().min(0, "Quantity must be zero or positive."),
  reason: z.enum(["RESTOCK", "ADJUSTMENT", "DAMAGE", "RETURN"]).default("RESTOCK"),
  reference: z.string().trim().optional(),
  note: z.string().trim().optional(),
});

export type StockAdjustmentFormValues = z.infer<typeof stockAdjustmentSchema>;
