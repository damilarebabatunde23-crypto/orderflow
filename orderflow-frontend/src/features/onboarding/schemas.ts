import { z } from "zod";

export const workspaceProfileSchema = z.object({
  // Step 1: Brand & Category
  name: z.string().trim().min(2, "Business name must be at least 2 characters."),
  slug: z
    .string()
    .trim()
    .min(2, "Storefront slug must be at least 2 characters.")
    .regex(/^[a-z0-9-]+$/, "Use lowercase letters, numbers, and hyphens only."),
  category: z.string().min(2, "Select a business category."),
  description: z.string().trim().max(800, "Keep description under 800 characters.").optional(),

  // Step 2: Contact & Location
  phone: z.string().trim().min(8, "Enter a valid business phone number."),
  email: z.string().trim().email("Enter a valid business email."),
  address: z.string().trim().min(3, "Enter your business street address."),
  state: z.string().min(2, "Select your state."),
  city: z.string().trim().min(2, "Enter your city or area (e.g. Lekki, Ikeja, Wuse)."),
  currency: z.string().min(3).default("NGN"),
  timezone: z.string().min(2).default("Africa/Lagos"),
  tax_rate: z.coerce.number().min(0).max(50).default(0),

  // Step 3: Social Media Links
  whatsapp_number: z.string().trim().optional(),
  instagram_handle: z.string().trim().optional(),
  tiktok: z.string().trim().optional(),
  facebook: z.string().trim().optional(),
  twitter: z.string().trim().optional(),
  website: z.string().trim().optional(),

  // Step 4: Delivery Preferences
  offers_pickup: z.boolean().default(true),
  pickup_address: z.string().trim().optional(),
  offers_nationwide_delivery: z.boolean().default(true),
  default_within_city_fee: z.coerce.number().min(0).default(2500),
  default_interstate_fee: z.coerce.number().min(0).default(5000),
  free_delivery_threshold: z.coerce.number().min(0).default(0),
  estimated_delivery_window: z.string().trim().default("1-3 business days"),
});

export type WorkspaceProfileFormValues = z.infer<typeof workspaceProfileSchema>;
