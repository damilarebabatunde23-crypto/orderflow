import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(1, "Password is required."),
});

export type LoginFormValues = z.infer<typeof loginSchema>;

export const registerSchema = z.object({
  first_name: z.string().trim().min(2, "First name is required."),
  last_name: z.string().trim().min(2, "Last name is required."),
  business_name: z.string().trim().min(2, "Business / store name is required."),
  email: z.string().trim().email("Enter a valid email address."),
  phone: z.string().trim().optional().default(""),
  whatsapp_number: z.string().trim().optional().default(""),
  instagram_handle: z.string().trim().optional().default(""),
  currency: z.enum(["NGN", "USD", "GHS", "KES", "GBP", "EUR"]).default("NGN"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .regex(/[A-Za-z]/, "Password must contain letters.")
    .regex(/[0-9]/, "Password must contain at least one number."),
});

export type RegisterFormValues = z.infer<typeof registerSchema>;
