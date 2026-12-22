import { z } from "zod";
import type { ExpenseTypeCode } from "@/types/api";

export const EXPENSE_TYPE_OPTIONS: { value: ExpenseTypeCode; label: string }[] = [
  { value: "DELIVERY", label: "Delivery & Logistics" },
  { value: "PACKAGING", label: "Packaging & Branding" },
  { value: "ADVERTISING", label: "Advertising & Influencers" },
  { value: "GATEWAY_FEE", label: "Payment Gateway & Bank Charges" },
  { value: "RENT_UTILITIES", label: "Rent, Fuel & Internet" },
  { value: "SALARIES", label: "Salaries & Staff Wages" },
  { value: "OTHER", label: "Other Operating Expense" },
];

export const EXPENSE_TYPE_LABELS: Record<string, string> = Object.fromEntries(
  EXPENSE_TYPE_OPTIONS.map((t) => [t.value, t.label])
);

export const EXPENSE_PAYMENT_METHODS = [
  { value: "BANK_TRANSFER", label: "Bank Transfer" },
  { value: "CASH", label: "Cash" },
  { value: "CARD", label: "Debit / Corporate Card" },
  { value: "POS", label: "POS" },
  { value: "OTHER", label: "Other" },
] as const;

export const DATE_RANGE_PRESETS = [
  { value: "today", label: "Today" },
  { value: "7d", label: "Last 7 Days" },
  { value: "30d", label: "Last 30 Days" },
  { value: "this_month", label: "This Month" },
  { value: "last_month", label: "Last Month" },
  { value: "custom", label: "Custom Range" },
] as const;

export const expenseFormSchema = z.object({
  title: z.string().trim().min(2, "Enter an expense title").max(180),
  expense_type: z.enum([
    "DELIVERY",
    "PACKAGING",
    "ADVERTISING",
    "GATEWAY_FEE",
    "RENT_UTILITIES",
    "SALARIES",
    "OTHER",
  ]),
  category: z.string().optional().default(""),
  amount: z.coerce.number().positive("Amount must be greater than zero"),
  expense_date: z.string().min(10, "Select a valid date"),
  vendor_name: z.string().max(140).optional().default(""),
  payment_method: z.enum(["BANK_TRANSFER", "CASH", "CARD", "POS", "OTHER"]).default("BANK_TRANSFER"),
  reference: z.string().max(120).optional().default(""),
  notes: z.string().max(500).optional().default(""),
});

export type ExpenseFormValues = z.infer<typeof expenseFormSchema>;
