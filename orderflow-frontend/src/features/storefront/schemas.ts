import { z } from "zod";

export const guestCheckoutSchema = z
  .object({
    customer_name: z.string().trim().min(2, "Enter your full name."),
    customer_phone: z.string().trim().min(8, "Enter a valid phone / WhatsApp number."),
    customer_email: z
      .union([z.string().trim().email("Enter a valid email."), z.literal("")])
      .optional(),
    fulfillment_type: z.enum(["DELIVERY", "PICKUP"]).default("DELIVERY"),
    delivery_state: z.string().optional(),
    delivery_city: z.string().trim().optional(),
    delivery_address: z.string().trim().optional(),
    notes: z.string().trim().max(400).optional(),
  })
  .superRefine((val, ctx) => {
    if (val.fulfillment_type === "DELIVERY") {
      if (!val.delivery_state || val.delivery_state.trim().length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["delivery_state"],
          message: "Select your delivery state.",
        });
      }
      if (!val.delivery_address || val.delivery_address.trim().length < 4) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["delivery_address"],
          message: "Enter your street delivery address.",
        });
      }
    }
  });

export type GuestCheckoutFormValues = z.infer<typeof guestCheckoutSchema>;

export const storefrontSettingsSchema = z.object({
  tagline: z.string().trim().max(200).default(""),
  welcome_message: z.string().trim().max(600).default(""),
  accent_color: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/, "Pick a valid hex color.")
    .default("#5B21B6"),
  delivery_fee_flat: z.coerce.number().min(0).default(2500),
  free_delivery_threshold: z.coerce.number().min(0).default(0),
  show_out_of_stock: z.boolean().default(true),
  enable_online_checkout: z.boolean().default(true),
  enable_whatsapp_checkout: z.boolean().default(true),
  is_published: z.boolean().default(true),
});

export type StorefrontSettingsFormValues = z.infer<typeof storefrontSettingsSchema>;
