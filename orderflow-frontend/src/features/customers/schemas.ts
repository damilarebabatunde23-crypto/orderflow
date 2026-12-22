import { z } from "zod";
import type { CustomerSegment } from "@/types/api";

export const CUSTOMER_SEGMENT_META: Record<
  CustomerSegment,
  {
    label: string;
    variant: "default" | "navy" | "success" | "warning" | "danger";
    description: string;
  }
> = {
  NEW: {
    label: "New Customer",
    variant: "default",
    description: "First-time inquiry or initial order",
  },
  REGULAR: {
    label: "Regular Buyer",
    variant: "success",
    description: "Consistent repeat shopper",
  },
  VIP: {
    label: "VIP Customer",
    variant: "navy",
    description: "High-LTV priority customer",
  },
  WHOLESALE: {
    label: "Wholesale / Bulk",
    variant: "default",
    description: "Reseller or bulk order account",
  },
  AT_RISK: {
    label: "Inactive / At Risk",
    variant: "warning",
    description: "Needs follow-up or win-back campaign",
  },
};

export const customerFormSchema = z.object({
  full_name: z.string().trim().min(2, "Full name is required").max(160),
  phone: z.string().trim().min(7, "Valid phone number is required").max(32),
  whatsapp_number: z.string().trim().max(32).optional().default(""),
  email: z
    .string()
    .trim()
    .optional()
    .default("")
    .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Enter a valid email address"),
  instagram_handle: z.string().trim().max(80).optional().default(""),
  state: z.string().trim().max(80).optional().default(""),
  city: z.string().trim().max(80).optional().default(""),
  shipping_address: z.string().trim().optional().default(""),
  segment: z.enum(["NEW", "REGULAR", "VIP", "WHOLESALE", "AT_RISK"]).default("NEW"),
  whatsapp_opt_in: z.boolean().default(true),
  marketing_opt_in: z.boolean().default(false),
  notes: z.string().trim().optional().default(""),
});

export type CustomerFormValues = z.infer<typeof customerFormSchema>;

export const customerNoteSchema = z.object({
  body: z.string().trim().min(2, "Enter a note before saving").max(2000),
});

export type CustomerNoteFormValues = z.infer<typeof customerNoteSchema>;
