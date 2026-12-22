import { z } from "zod";
import type { OrderChannel, OrderPaymentStatus, OrderStatusCode } from "@/types/api";

export const ORDER_LIFECYCLE_FLOW: OrderStatusCode[] = [
  "NEW_ORDER",
  "AWAITING_CONFIRMATION",
  "CONFIRMED",
  "PROCESSING",
  "READY_FOR_DISPATCH",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
];

export const ORDER_EXCEPTION_STATUSES: OrderStatusCode[] = [
  "ON_HOLD",
  "CANCELLED",
  "RETURNED",
  "REFUNDED",
];

export const ORDER_STATUS_META: Record<
  OrderStatusCode,
  {
    label: string;
    variant: "default" | "navy" | "success" | "warning" | "danger";
  }
> = {
  NEW_ORDER: { label: "New Order", variant: "default" },
  AWAITING_CONFIRMATION: { label: "Awaiting Confirmation", variant: "warning" },
  PENDING: { label: "Pending", variant: "warning" },
  CONFIRMED: { label: "Confirmed", variant: "default" },
  PROCESSING: { label: "Processing", variant: "default" },
  READY_FOR_DISPATCH: { label: "Ready for Dispatch", variant: "navy" },
  OUT_FOR_DELIVERY: { label: "Out for Delivery", variant: "navy" },
  SHIPPED: { label: "Shipped", variant: "navy" },
  DELIVERED: { label: "Delivered", variant: "success" },
  COMPLETED: { label: "Completed", variant: "success" },
  ON_HOLD: { label: "On Hold", variant: "warning" },
  CANCELLED: { label: "Cancelled", variant: "danger" },
  RETURNED: { label: "Returned", variant: "danger" },
  REFUNDED: { label: "Refunded", variant: "danger" },
};

export const PAYMENT_STATUS_META: Record<
  OrderPaymentStatus,
  {
    label: string;
    variant: "default" | "navy" | "success" | "warning" | "danger";
  }
> = {
  UNPAID: { label: "Unpaid", variant: "danger" },
  PARTIAL: { label: "Partial", variant: "warning" },
  PAID: { label: "Paid", variant: "success" },
  REFUNDED: { label: "Refunded", variant: "navy" },
};

export const ORDER_CHANNEL_OPTIONS: { value: OrderChannel; label: string }[] = [
  { value: "WHATSAPP", label: "WhatsApp" },
  { value: "INSTAGRAM", label: "Instagram" },
  { value: "STOREFRONT", label: "Online Storefront" },
  { value: "TIKTOK", label: "TikTok" },
  { value: "FACEBOOK", label: "Facebook" },
  { value: "MANUAL", label: "Walk-in / In-Person" },
  { value: "OTHER", label: "Other Channel" },
];

export interface ParsedSocialDm {
  customer_name: string;
  customer_phone: string;
  delivery_address: string;
  notes: string;
}

/**
 * Extracts Nigerian phone numbers, customer name, and delivery address from a raw
 * WhatsApp or Instagram DM message pasted by a vendor or sales representative.
 */
export function parseSocialOrderMessage(rawText: string): ParsedSocialDm {
  const cleaned = rawText.trim();
  if (!cleaned) {
    return { customer_name: "", customer_phone: "", delivery_address: "", notes: "" };
  }

  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  // Match Nigerian numbers (+234 803..., +234803..., 234..., or 070/080/081/090/091...)
  const phoneRegex = /(?:\+?234[\s-]?|0)[789][01]\d(?:[\s-]?\d){7}/;
  const phoneMatch = cleaned.match(phoneRegex);
  const customer_phone = phoneMatch ? phoneMatch[0].replace(/[\s-]/g, "") : "";

  let customer_name = "";
  let delivery_address = "";
  const remainingNotes: string[] = [];

  for (const line of lines) {
    const nameMatch = line.match(/^(?:name|customer|buyer)\s*[:\-]\s*(.+)$/i);
    if (nameMatch && !customer_name) {
      customer_name = nameMatch[1].trim();
      continue;
    }

    const addrMatch = line.match(
      /^(?:address|location|deliver(?:y)?(?:\s+to)?|drop(?:\s*off)?)\s*[:\-]\s*(.+)$/i
    );
    if (addrMatch && !delivery_address) {
      delivery_address = addrMatch[1].trim();
      continue;
    }

    if (/^(?:phone|tel|whatsapp|number)\s*[:\-]/i.test(line)) {
      continue;
    }

    const strippedPhoneLine = line.replace(phoneRegex, "").replace(/^[\s,.\-|]+|[\s,.\-|]+$/g, "");
    if (!strippedPhoneLine) {
      continue;
    }

    remainingNotes.push(strippedPhoneLine);
  }

  // Fallback heuristics when buyer sends unstructured multi-line chat
  if (!customer_name && remainingNotes.length > 0) {
    const first = remainingNotes[0].replace(phoneRegex, "").trim();
    if (first && first.split(/\s+/).length <= 4 && !/\d{3,}/.test(first)) {
      customer_name = first.replace(/^[,.\-:]+|[,.\-:]+$/g, "").trim();
      remainingNotes.shift();
    }
  }

  if (!delivery_address) {
    const addrIdx = remainingNotes.findIndex((l) =>
      /\b(?:street|st|road|rd|avenue|ave|crescent|estate|close|lekki|ikeja|abuja|wuse|surulere|yaba|ajah|victoria island|port harcourt|ibadan)\b/i.test(
        l
      )
    );
    if (addrIdx !== -1) {
      delivery_address = remainingNotes[addrIdx];
      remainingNotes.splice(addrIdx, 1);
    }
  }

  return {
    customer_name,
    customer_phone,
    delivery_address,
    notes: remainingNotes.join(" | "),
  };
}

export const orderItemInputSchema = z
  .object({
    product: z.string().optional().default(""),
    variation: z.string().optional().default(""),
    product_name: z.string().optional().default(""),
    unit_price: z.coerce.number().min(0, "Unit price cannot be negative"),
    quantity: z.coerce.number().int().min(1, "Quantity must be at least 1"),
  })
  .superRefine((val, ctx) => {
    if (!val.product && !val.product_name.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["product_name"],
        message: "Select a catalog product or enter a custom item name",
      });
    }
  });

export const manualOrderSchema = z
  .object({
    customer_mode: z.enum(["NEW", "EXISTING"]).default("NEW"),
    customer: z.string().optional().default(""),
    customer_name: z.string().optional().default(""),
    customer_phone: z.string().optional().default(""),
    customer_email: z
      .string()
      .optional()
      .default("")
      .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Enter a valid email"),
    channel: z.enum([
      "WHATSAPP",
      "INSTAGRAM",
      "STOREFRONT",
      "FACEBOOK",
      "TIKTOK",
      "MANUAL",
      "OTHER",
    ]),
    status: z
      .enum([
        "NEW_ORDER",
        "AWAITING_CONFIRMATION",
        "PENDING",
        "CONFIRMED",
        "PROCESSING",
      ])
      .default("NEW_ORDER"),
    assigned_to: z.string().optional().default(""),
    promo_code: z.string().optional().default(""),
    discount_total: z.coerce.number().min(0, "Discount cannot be negative").default(0),
    delivery_fee: z.coerce.number().min(0, "Delivery fee cannot be negative").default(0),
    delivery_method: z.string().min(2, "Specify delivery method").default("Standard Delivery"),
    delivery_address: z.string().optional().default(""),
    delivery_notes: z.string().optional().default(""),
    notes: z.string().optional().default(""),
    items: z.array(orderItemInputSchema).min(1, "Add at least one item to the order"),
  })
  .superRefine((val, ctx) => {
    if (val.customer_mode === "EXISTING") {
      if (!val.customer) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["customer"],
          message: "Select an existing customer",
        });
      }
    } else {
      if (!val.customer_name.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["customer_name"],
          message: "Customer name is required",
        });
      }
      if (!val.customer_phone.trim() || val.customer_phone.trim().length < 7) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["customer_phone"],
          message: "Valid phone / WhatsApp number is required",
        });
      }
    }
  });

export type ManualOrderFormValues = z.infer<typeof manualOrderSchema>;

export const promoCodeSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(3, "Code must be at least 3 characters")
      .max(40, "Code is too long")
      .regex(/^[A-Za-z0-9_-]+$/, "Use letters, numbers, hyphens, or underscores only"),
    description: z.string().max(200).optional().default(""),
    discount_type: z.enum(["PERCENTAGE", "FIXED"]),
    discount_value: z.coerce.number().positive("Discount value must be greater than 0"),
    min_order_amount: z.coerce.number().min(0, "Minimum spend cannot be negative").default(0),
    max_uses: z
      .union([z.coerce.number().int().positive(), z.literal(""), z.null()])
      .optional()
      .default(""),
    expires_at: z.string().optional().default(""),
    is_active: z.boolean().default(true),
  })
  .superRefine((val, ctx) => {
    if (val.discount_type === "PERCENTAGE" && val.discount_value > 100) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["discount_value"],
        message: "Percentage discount cannot exceed 100%",
      });
    }
  });

export type PromoCodeFormValues = z.infer<typeof promoCodeSchema>;
