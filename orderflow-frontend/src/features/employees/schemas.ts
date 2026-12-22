import { z } from "zod";

export const inviteEmployeeSchema = z.object({
  email: z.string().trim().email("Enter a valid employee email."),
  first_name: z.string().trim().min(2, "First name is required."),
  last_name: z.string().trim().min(2, "Last name is required."),
  phone: z.string().trim().optional(),
  role: z.enum(["MANAGER", "SALES", "INVENTORY", "DELIVERY"]),
  password: z
    .string()
    .min(8, "Temporary password must be at least 8 characters."),
});

export type InviteEmployeeFormValues = z.infer<typeof inviteEmployeeSchema>;
